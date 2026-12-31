// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { shiftOpensOn } from "@/lib/registration-window"
import { PUBLIC_ORG_WHERE } from "@/lib/org-approval"
import { ORG_HEADER } from "@/lib/org-subdomain"
import { NextResponse } from "next/server"
import { birthDateSchema } from "@/lib/civil-date"
import { prisma } from "@/lib/prisma"
import type { Event, EventGroupLink, EventQuestion, Organization, Registration, Shift, ShiftShareLink } from "@/generated/prisma/client"
import { formatCalendarDay, generateToken } from "@/lib/utils"
import { deliverAfterResponse, enqueueNotifications } from "@/lib/notifications/outbox"
import { buildSignupNotifications, type CreatedRegistration } from "@/lib/signup-notifications"
import { groupsConfirmation, queueAddedShiftsConfirmation } from "@/lib/notifications/added-shifts-confirmation"
import { frenchCancelDeadline } from "@/lib/cancel-deadline-answer"
import { cancelPolicySentence } from "@/lib/cancel-deadline-text"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { logEvent } from "@/lib/event-log"
import { reportError } from "@/lib/report-error"
import {
  BOOKED_STATUSES,
  COMMITTED_STATUSES,
  LIVE_STATUSES,
  OCCUPYING_STATUSES,
  ShiftFullError,
  isSignupContention,
  isUniqueViolation,
} from "@/lib/registration-capacity"
import { z } from "zod"
import { SIGNUP_ADDRESS_LIMIT, SIGNUP_COMMENT_MAX, SIGNUP_ID_MAX, SIGNUP_PHONE_MAX, SIGNUP_SHIFTS_MAX, tooLongProblem, tooLongSignupField } from "@/lib/signup-limits"
import { signupAddressLimitKey } from "@/lib/signup-address-limit"
import { linkTargetInclude } from "@/lib/personal-link-send"
import { sendNotification } from "@/lib/notifications"
import { linkToken, registrationToken } from "@/lib/token-vault"
import type { SignupRefusalReason } from "@/lib/signup-refusal"
import { tooManyRequestsResponse } from "@/lib/api-error"
import { checkAnswers, consistentAdditions, planAnswerWrites } from "@/lib/event-questions"
import { askedQuestions } from "@/lib/question-scope"
import { reservedRoles } from "@/lib/role-reservation"
import { answerConditionProblems, answerConditionRefusal, reservedAnswerConditions } from "@/lib/role-answer"
import { assignedOnlyRoles, asksAssignedOnly } from "@/lib/role-assignment"
import {
  answersRefusal,
  existingOverlapRefusal,
  fullShift,
  fullShiftRefusal,
  minimumAgeRefusal,
  notOpenYetRefusal, overlapWithExisting,
  registrationWindowRefusal,
  requiredPhoneRefusal,
  reservedRoleRefusal,
  selectionOverlapRefusal,
  pastShiftRefusal,
  duplicateSignupRefusal,
  staleLinkRefusal,
  busySignupRefusal,
  unreadableFieldRefusal,
  type SignupRefusal,
} from "@/lib/signup-eligibility"
import { RoleLimitError, roleLimitMessage } from "@/lib/role-limit"
import { eventAsksConvention, resolveCharterText } from "@/lib/volunteer-charter"
import { hashCharterText } from "@/lib/charter-hash"
import { lockSignupVolunteer, SignupMatchMovedError } from "@/lib/signup-volunteer"
import { touchOrgActivity } from "@/lib/org-activity"
import { isKnownMinor, signupNoticeVersion, signupRosterRefused } from "@/lib/shift-roster"
import { applySignupRosterChoice, logRosterChange, type RosterChange } from "@/lib/roster-consent-write"
import { parseGroupCode } from "@/lib/group-links"
import { parseShiftShareCode, shiftShareBooking, shiftShareStartedRefusal } from "@/lib/shift-share-links"
import { sendSignupNotice, signupNotice } from "@/lib/signup-notice"
import type { SignupConflict } from "@/lib/signup-conflict"
import { orgTimeZone } from "@/lib/time-zone"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { promoteNextInWaitlist } from "@/lib/waitlist"
import { orgBaseUrl } from "@/lib/urls"
import { hashToken } from "@/lib/token-hash"
import { confirmationDeadlineLabel, emailConfirmationAnswer, noticeConfirmationSummary, pendingConfirmationSummary } from "@/lib/signup-confirmation"
import { SIGNUP_ATTEMPTS, uniqueViolationStep } from "@/lib/signup-retry"
import { createPendingSeries, createSeriesAtSignup, seriesConfirmPayload, seriesSlots, SIGNUP_SERIES_MAX } from "@/lib/registration-series-signup"
import { findPendingSignupConfirmation, newSignupConfirmationToken, pendingSignupConfirmationShiftIds, replacePendingSignupConfirmation } from "@/lib/signup-confirmation-server"
import { recordTokenMiss, tokenLookupsBlocked } from "@/lib/token-rate-limit"
import { contactPhone } from "@/lib/contact-phone"
import { myAnswersQuery, storedAnswers } from "@/lib/my-answers"
import { answerChanges, answersEditState, type AnswerChange } from "@/lib/answer-changes"
import { recordAnswerChanges, writeAnswerChanges } from "@/lib/answer-change-save"
import { contactChanges, type ContactChange, type SignupUpdates } from "@/lib/signup-updates"
import { reproducibleFrom, workloadRefusalBody } from "@/lib/workload-guard"
import {
  AssignedOnlyError, DuplicateError, OverlapError, SignupRefusalError, SignupWorkloadError, StaleProofError,
  judgeSignupWorkload, lockSignupShifts, planSignupPlacements,
} from "@/lib/signup-transaction"
import { clearShiftDeclines } from "@/lib/shift-decline-clear"
import { WORKLOAD_PRIVATE_REFUSAL, type WorkloadFinding } from "@/lib/workload-policy"
import { workloadRefusalOf, type WorkloadRefusal } from "@/lib/workload-refusal"
import { emailEqualsInsensitive } from "@/lib/email-lookup"

const schema = z.object({
  eventId: z.string().max(SIGNUP_ID_MAX),
  shiftIds: z.array(z.string().max(SIGNUP_ID_MAX)).min(1).max(SIGNUP_SHIFTS_MAX),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().trim().toLowerCase().email(),
  // Bounded (#1047): the text is shown to organisers and exported to CSV.
  phone: z.string().max(SIGNUP_PHONE_MAX).optional(),
  // A real, past day (audit): an invalid string became an Invalid Date that passed every age check.
  // The form sends "" when no shift needs it: that is no birth date, not an invalid one.
  birthDate: z.preprocess((v) => (v === "" ? undefined : v), birthDateSchema.optional()),
  comment: z.string().max(SIGNUP_COMMENT_MAX).optional(),
  consent: z.literal(true),
  // The volunteer ticked "J'ai lu et j'accepte la convention des bénévoles" (#569). Checked below
  // from the raw body, only when the organisation asks for a convention (#1468): reading it
  // through the schema would refuse a stale page that sends nothing while no convention is asked.
  inviteToken: z.string().max(200).optional(),
  /** Answers to the event's custom questions (#483), by question id. */
  answers: z.record(z.string(), z.unknown()).optional(),
  /** Code of the share link per group (#947) the page was opened with; resolved below, never an id. */
  groupCode: z.string().max(64).optional(),
  /** Code of the share link for one shift (#1386) the page was opened with; resolved below. */
  shiftLinkCode: z.string().max(64).optional(),
  /**
   * The personal link of the volunteer's session on this event (#1013), when they come from their
   * personal page for more shifts: proof they own their address, so what they change in the form
   * (name, phone, answers) is saved. Resolved below, for this event and this address only.
   */
  personalToken: z.string().max(200).optional(),
  /**
   * « Visibilité » (shift roster, #1068), asked only when the event has it on: true = by name.
   * Never authority on its own: see choiceAfterSignup (src/lib/shift-roster.ts).
   */
  rosterNameVisible: z.boolean().optional(),
  /** The version of the roster text the form showed (#1068); absent from older pages = V1. */
  rosterNoticeVersion: z.string().max(40).optional(),
  /**
   * « Venir chaque mardi » ticked for these selected shifts (#1921): the server reads their rule and
   * slot itself, and only keeps the ones also in shiftIds.
   */
  seriesShiftIds: z.array(z.string().max(SIGNUP_ID_MAX)).max(SIGNUP_SERIES_MAX).optional(),
})

/**
 * The sign-up transaction (#1838). A waiting sign-up gives up on the locks after
 * SIGNUP_LOCK_TIMEOUT_MS; this bounds the work itself. A selection of hundreds of shifts (a season
 * of recurring ones) took about 1.8 s for 500 on a local database, so the default 5 seconds left a
 * thousand-shift selection to fail after doing all its work.
 */
const SIGNUP_TRANSACTION = { timeout: 15_000 } as const

type SignupOutcome = {
  registrations: Awaited<ReturnType<typeof prisma.registration.create>>[]
  volunteerId: string
  createdNow: boolean
  matchErased: boolean
  outboxIds: string[]
  /** Saved from the personal link's form (#1013); null without one. */
  updates: { contact: ContactChange[]; answers: AnswerChange[] } | null
  /** The shift roster choice this sign-up changed (#1068), to log; null if none. */
  rosterChange?: RosterChange | null
  /** Refused because of the address's own registrations, without proof of it (AUTHZ-01). */
  notRecorded?: boolean
  /** A pending request waiting for the address's confirmation (#1253). */
  emailConfirmation?: { expiresAt: Date; held: number; waiting: number }
  /** Places freed by replacing this address's previous pending request (#1253). */
  releasedShiftIds?: string[]
}

type SignupAfterCommitInput = {
  outcome: SignupOutcome
  event: { id: string; title: string; organizationId: string; confirmationMessage: string | null }
  eventId: string
  organizationId: string
  firstName: string
  lastName: string
  inviteToken: string | undefined
  groupLink: { name: string } | null
  tokens: Map<string, string>
  timeZone: string
  ownsEmail: boolean
  /** The selected shifts « Venir chaque mardi » was ticked for (#1921). */
  seriesShiftIds: string[]
}

type SignupPreflightContext = {
  parsed: { data: z.infer<typeof schema> }
  event: Event & { organization: Pick<Organization, "slug" | "timeZone" | "volunteerCharter" | "hasOrgInsurance" | "name" | "volunteerConventionEnabled"> }
  conventionAsked: boolean
  refuse: (refusal: SignupRefusal) => NextResponse
  shiftShareLink: Pick<ShiftShareLink, "id" | "shiftId" | "acceptsAfterClose"> | null
  confirmsByEmail: boolean
  previousConfirmationShiftIds: string[]
  shifts: (Shift & { registrations: Pick<Registration, "id">[] })[]
  roleShifts: Pick<Shift, "roleName" | "reservedTags" | "reservedQuestionId" | "reservedAnswers" | "assignedOnly">[]
  timeZone: string
  groupLink: Pick<EventGroupLink, "id" | "name"> | null
  eventQuestions: Pick<EventQuestion, "id" | "label" | "type" | "options" | "required" | "minValue" | "maxValue" | "parentId" | "showIfValues" | "displayScope" | "displayRoleNames">[]
}

type SignupPreflightResult = SignupPreflightContext | NextResponse

export async function POST(req: Request) {
  const preflight = await prepareSignupPreflight(req)
  if (preflight instanceof NextResponse) return preflight
  const {
    parsed,
    event,
    conventionAsked,
    refuse,
    shiftShareLink,
    confirmsByEmail,
    previousConfirmationShiftIds: initialPreviousConfirmationShiftIds,
    shifts,
    roleShifts,
    timeZone,
    groupLink,
    eventQuestions,
  } = preflight
  let previousConfirmationShiftIds = initialPreviousConfirmationShiftIds
  const { eventId, shiftIds, firstName, lastName, email, phone, birthDate, comment, inviteToken, personalToken } = parsed.data
  const seriesShiftIds = (parsed.data.seriesShiftIds ?? []).filter((id) => shiftIds.includes(id))

  // Volunteer is org-scoped: each (organizationId, email) is a unique roster entry.
  //
  // Nothing here proves the submitter owns `email` (#285, #312): anyone can type someone else's
  // address, known to the organization or not. So the management link (editToken: it opens
  // /my, which lists the volunteer's registrations, tokens and phone) is never returned on
  // screen — it goes out by email only — and an existing profile isn't changed. The one proof
  // of ownership is a valid member invite, which was emailed to that very volunteer.
  const organizationId = event.organizationId
  const birthDateValue = birthDate ? new Date(birthDate) : undefined
  // Case-insensitive: addresses stored before normalization (#310) may still have capitals
  // (case-only duplicates left for manual review); `email` itself is already normalized.
  const existing = await prisma.volunteer.findFirst({
    where: { email: emailEqualsInsensitive(email), organizationId },
    select: { id: true },
  })
  let ownsEmail = false
  // The personal link of this very member on this event (#1013): what the form started from (name,
  // phone as the personal page shows it), to save what changed. Another member's link, another
  // event's or a cancelled one proves nothing: the sign-up then follows the rules above.
  let personal: { stored: { firstName: string; lastName: string; phone: string | null } } | null = null
  // Which link gave the proof: read here, before the transaction, and checked again under the
  // member lock (#1138 follow-up), where it is the only authority.
  let inviteProof = false
  let heldRoles: string[] = []
  let hiddenRoles = new Set<string>()
  if (existing) {
    if (inviteToken) {
      const invite = await prisma.memberInvite.findFirst({
        where: { ...linkToken.where(inviteToken), eventId, volunteerId: existing.id },
        select: { id: true },
      })
      inviteProof = invite != null
      ownsEmail = inviteProof
    }
    if (personalToken && !(await tokenLookupsBlocked(req))) {
      const link = await prisma.registration.findFirst({
        where: { ...registrationToken.where(personalToken), eventId, status: { in: [...LIVE_STATUSES] } },
        select: { volunteerId: true, phone: true, volunteer: { select: { firstName: true, lastName: true, phone: true } } },
      })
      if (!link) await recordTokenMiss(req)
      else if (link.volunteerId === existing.id) {
        const others = await prisma.registration.findMany({
          where: { volunteerId: existing.id, eventId, status: { in: [...LIVE_STATUSES] } },
          select: { phone: true, shift: { select: { roleName: true } } },
        })
        // The form from the personal link starts from the shifts already held (#1013): their
        // postes' questions are on it too (#1140).
        heldRoles = others.map((r) => r.shift.roleName)
        // Same phone as the personal page shows (GET /api/public/registrations/[token]).
        const shownPhone = contactPhone({ phone: link.phone?.trim() || others.find((r) => r.phone?.trim())?.phone, volunteer: link.volunteer })
        personal = { stored: { firstName: link.volunteer.firstName, lastName: link.volunteer.lastName, phone: shownPhone } }
        ownsEmail = true
      }
    }

    // The early answers about the address's own registrations (already on the shift, overlap) only
    // with proof that the submitter owns it (AUTHZ-01): otherwise they would tell anyone typing an
    // address where its owner is. Without proof, the same checks run under the lock below, and a
    // refusal they give is answered like any sign-up without proof, explained by email to the owner.
    if (ownsEmail && !confirmsByEmail) {
      const existingRegs = await prisma.registration.findMany({
        where: { volunteerId: existing.id, shiftId: { in: shiftIds }, status: { in: [...BOOKED_STATUSES] } },
        select: { id: true },
      })
      if (existingRegs.length > 0) return alreadyRegistered(existing.id, eventId)

      const allEventRegs = await prisma.registration.findMany({
        where: { volunteerId: existing.id, eventId, status: { in: [...COMMITTED_STATUSES] } },
        include: { shift: true },
      })
      // Roles of the event assigned by the organisation only (#1145): an overlap with one of their
      // shifts is refused without naming it.
      hiddenRoles = assignedOnlyRoles(await prisma.shift.findMany({
        where: { eventId, status: { not: "cancelled" }, assignedOnly: true },
        select: { roleName: true, assignedOnly: true },
      }))
      const clashRefusal = existingOverlapRefusal(allEventRegs, shifts, hiddenRoles, event.overlapsAllowed)
      if (clashRefusal) return refuse(clashRefusal)
    }
  }

  // A public sign-up waiting for its email confirmation must not be a way to flood one address
  // (#1253): one pending request per address already replaces the previous, and this caps the
  // confirmations sent per address, event and connection: a stranger only uses up their own budget,
  // never the address owner's from another connection. Many connections are stopped by the
  // per-recipient cap at delivery (send-limits.ts). Hashed: neither lands in RateLimit.
  if (confirmsByEmail && !ownsEmail) {
    const address = signupAddressLimitKey(eventId, email, getClientIp(req))
    const addressLimit = await rateLimit(address, "signup-email-confirm-address", SIGNUP_ADDRESS_LIMIT.max, SIGNUP_ADDRESS_LIMIT.windowMs)
    if (!addressLimit.ok) {
      return tooManyRequestsResponse("Trop de demandes pour cette adresse. Réessaie dans une heure.", {
        refusal: { code: "tooManyAddress" },
        headers: { "Retry-After": String(addressLimit.retryAfter) },
      })
    }
  }

  // Only the questions asked for these postes (#1140) are checked, required and written: an answer
  // posted for another one is ignored, and its stored answer kept (never cleared below). Without
  // the personal link, only the shifts chosen count: the form knows nothing of the others (an
  // invitation proves the address, it doesn't widen what was asked).
  const questions = askedQuestions(eventQuestions, [...shifts.map((s) => s.roleName), ...(personal ? heldRoles : [])])
  const answerCheck = checkAnswers(questions, parsed.data.answers)
  if (!answerCheck.ok) return refuse(answersRefusal(answerCheck)!)

  // Answer conditions (#962). Without proof of the address, only what this form says counts, as
  // for a new person: the condition is self-declared anyway, and reading a known member's stored
  // answer would turn the refusal into an oracle on it, where every other unproven sign-up gets
  // the same answer (AUTHZ-01). That stored answer is never replaced without proof
  // (planAnswerWrites below). With proof (personal link, invitation), the stored answer is the
  // base and the form's answers replace it, so « Mes inscriptions » need not send it again.
  const answerConditions = reservedAnswerConditions(roleShifts)
  let effectiveAnswers = new Map(answerCheck.values)
  if (answerConditions.size > 0 && existing && ownsEmail) {
    const stored = await prisma.questionAnswer.findMany({ where: { eventId, volunteerId: existing.id }, select: { questionId: true, values: true } })
    effectiveAnswers = new Map(stored.filter((row) => row.values.length > 0).map((row) => [row.questionId, row.values]))
    for (const [questionId, values] of answerCheck.values) effectiveAnswers.set(questionId, values)
  }
  const answerProblems = answerConditionProblems(shifts, answerConditions, effectiveAnswers)
  if (answerProblems.length > 0) {
    const activeQuestionIds = new Set(eventQuestions.map((q) => q.id))
    const inactiveQuestionIds = [...new Set(answerProblems
      .map((p) => p.condition.questionId)
      .filter((questionId) => !activeQuestionIds.has(questionId)))]
    if (inactiveQuestionIds.length > 0) {
      reportError("registration.reserved_question_inactive")(
        new Error("A shift references an inactive reserved-answer question"),
      )
    }
    const inactiveQuestions = inactiveQuestionIds.length > 0
      ? await prisma.eventQuestion.findMany({
          where: { eventId, id: { in: inactiveQuestionIds } },
          select: { id: true, label: true },
        })
      : []
    const labels = new Map([
      ...eventQuestions.map((q) => [q.id, q.label] as const),
      ...inactiveQuestions.map((q) => [q.id, q.label] as const),
    ])
    const messageForProblem = (p: typeof answerProblems[number]) => {
      const label = labels.get(p.condition.questionId)
      return label?.trim()
        ? answerConditionRefusal(label, p.condition.answers)
        : "Ce poste est réservé selon la réponse à une question qui n’est plus disponible."
    }
    const messages = answerProblems.map(messageForProblem)
    return refuse({
      status: 403,
      body: {
        error: messages.join(" "),
        reservedAnswerShiftIds: answerProblems.map((p) => p.shiftId),
        questionErrors: answerProblems.map((p) => ({ questionId: p.condition.questionId, message: messageForProblem(p) })),
        refusal: { code: "conditions", conditions: answerProblems.map((p) => {
          const question = labels.get(p.condition.questionId)
          return question?.trim() ? { question, answers: p.condition.answers } : { question: null }
        }) },
      },
    })
  }

  // Chaque inscription reçoit son propre token unique.
  // On retourne le token de la première comme lien de confirmation.
  //
  // Capacity, waitlist position and creation happen in one transaction holding a lock on the
  // selected shifts (#264): two sign-ups racing for the last spot are serialized, so only one
  // gets it and the other is waitlisted or refused. The partial unique index backs up the
  // "already registered" check above against a double submit racing itself.
  // One token per new registration, kept in clear only in memory: the confirmation email and
  // the response need it, the DB only stores its hash and encrypted copy (#290).
  const tokens = new Map(shiftIds.map((id) => [id, generateToken()]))

  // Proof of acceptance (#569): the exact text shown to this volunteer, hashed. CharterVersion
  // resolves the hash back to its text later; upserted once per distinct text an organization has
  // shown (never overwritten: "create" wins a race, "update" is a no-op on an existing row).
  // Without a convention (#1468) there is nothing to prove: no hash, no date, no CharterVersion.
  let charterHash: string | null = null
  let charterAcceptedAt: Date | null = null
  if (conventionAsked) {
    const charterText = resolveCharterText(event.organization.volunteerCharter, event.organization.hasOrgInsurance)
    charterHash = hashCharterText(charterText)
    charterAcceptedAt = new Date()
    // Stored before the transaction, outside the shift locks (AUTHZ-04): a first sign-up's insert of
    // a new text no longer makes every concurrent one wait for its commit. Never overwritten ("create"
    // wins a race, "update" is a no-op); a text kept although the sign-up then fails is harmless, it
    // is the text the organisation shows.
    // Two first sign-ups racing on a new text: the loser's insert hits the unique key, the row is there.
    try {
      await prisma.charterVersion.upsert({
        where: { organizationId_hash: { organizationId, hash: charterHash } },
        create: { organizationId, hash: charterHash, text: charterText },
        update: {},
      })
    } catch (e) {
      if (!isUniqueViolation(e)) throw e
    }
  }

  // Notifications of this sign-up, built by the usual helpers into an outbox collector (#293).
  // Built and stored inside the registration transaction (#352): the registrations and their
  // notifications commit together, then delivery runs after the response. The helpers only read
  // (admins, sector leaders), so the shift locks are held a few queries longer, no more.
  const buildNotifications = (registrations: CreatedRegistration[], volunteerId: string, groupedConfirmation: boolean, current: typeof shifts) => buildSignupNotifications({
    event,
    shifts: current,
    volunteer: { id: volunteerId, email, firstName, lastName },
    registrations,
    tokens,
    groupedConfirmation,
  })

  let outcome!: SignupOutcome
  let matchId = existing?.id ?? null
  // Where the last attempt placed each selected shift, for an answer given outside the transaction.
  let lastPlacements: { status: string; startsAt: Date }[] | null = null
  for (let attempt = 1; ; attempt++) {
    try {
      outcome = await prisma.$transaction(async (tx) => {
        // Locks in the usual order (workload, shifts, then the member below), the shifts read
        // again under their lock, refusals of what is no longer open (src/lib/signup-transaction.ts).
        const { workloadGate, current } = await lockSignupShifts(tx, {
          eventId, shifts, lockIds: [...shiftIds, ...previousConfirmationShiftIds], shiftShareLink, timeZone,
        })

        // A new volunteer is created in the same transaction as their registrations (#309): if the
        // registration fails (shift full, overlap, duplicate), no member record is left behind.
        // Then the volunteer is locked (#285): two concurrent sign-ups of the same person to two
        // different, overlapping shifts lock different shift rows, so the overlap check has to be
        // redone under a per-volunteer lock too. Always shifts first, then volunteer: same order
        // everywhere. A match erased since the lookup above (#516) counts as no match: a new record
        // is created, nothing of this submission lands on the erased one; a match that lost the
        // address (#1138 follow-up) rolls this transaction back (src/lib/signup-volunteer.ts).
        const resolved = await lockSignupVolunteer(tx, {
          existingId: matchId,
          organizationId,
          email,
          create: { firstName, lastName, phone, birthDate: birthDateValue },
        })
        const { volunteerId, createdNow, matchErased } = resolved
        // The proof read before the transaction counts only if it still holds now, under the member
        // lock (#1138 follow-up): same member, still at the submitted address (lockSignupVolunteer),
        // and the very link that gave it still this member's, on this event. An organiser who
        // corrected the address meanwhile renewed every link: the request is then refused, with no
        // link returned and nothing written from the old one. If the correction comes second, it
        // renews the links this sign-up creates too. A match erased meanwhile (#516) keeps its own
        // rule: the sign-up goes on as an unproven one, on a new record.
        if (ownsEmail && !matchErased) {
          const sameMember = existing != null && volunteerId === existing.id && !createdNow
          const stillHolds = sameMember
            && (!inviteProof || (await tx.memberInvite.findFirst({ where: { ...linkToken.where(inviteToken!), eventId, volunteerId }, select: { id: true } })) != null)
            && (!personal || (await tx.registration.findFirst({ where: { ...registrationToken.where(personalToken!), eventId, volunteerId, status: { in: [...LIVE_STATUSES] } }, select: { id: true } })) != null)
          if (!stillHolds) throw new StaleProofError()
        }
        // With proof of the address, every refusal is precise. Without it (AUTHZ-01), the refusals
        // that come from the address's own registrations are only recorded here: the public ones
        // (full, ended, limits of the selection alone) still decide first, the same for any address,
        // then nothing is written and the owner is told by email (signupNotice below).
        const proven = ownsEmail && !matchErased
        // One pending request per address and event (#1253): a new sign-up replaces it and frees
        // its held places in this same transaction. A proven sign-up replaces it too, then follows
        // the usual path directly (no confirmation email). Read now, replaced only once this sign-up
        // is known to be recorded: one that is not (a conflict below) leaves it as it was. Until
        // then its own places are left out of the checks and counts below, as the replacement will
        // free them before anything of this sign-up is written.
        const pending = confirmsByEmail ? await findPendingSignupConfirmation(tx, { eventId, email }) : null
        const pendingIds = pending?.registrations.map((r) => r.id) ?? []
        const notPending = pendingIds.length > 0 ? { id: { notIn: pendingIds } } : {}
        // Already on a shift, overlap, limit per poste, places (src/lib/signup-transaction.ts).
        const planned = await planSignupPlacements(tx, {
          eventId, volunteerId, shiftIds, current, proven, notPending, hiddenRoles, overlapsAllowed: event.overlapsAllowed, viaShiftShareLink: shiftShareLink != null,
        })
        const { placements, liveNow } = planned
        let conflict: SignupConflict | null = planned.conflict
        const placed = placements.map((p) => ({ status: p.placement.status, startsAt: shiftStartsAt(p.shift, timeZone) }))
        lastPlacements = placed
        const confirmationSummary = (now: Date) => pendingConfirmationSummary(placed, now)
        // Workload protection (#1171), judged before anything is written, conflict or not.
        const workloadConflict = await judgeSignupWorkload(tx, { eventId, volunteerId, workloadGate, placements, liveNow, proven, createdNow, birthDateValue })
        conflict ??= workloadConflict
        // Not recorded (AUTHZ-01): nothing written for the sign-up; the notice to the owner is
        // queued in this very transaction, which commits like a recorded one would.
        if (conflict) {
          const notice = await signupNotice(tx, { volunteerId, eventId, conflict })
          const outboxIds = notice ? await enqueueNotifications([notice], tx, { organizationId: event.organizationId }) : []
          return {
            registrations: [], volunteerId, createdNow, matchErased, outboxIds, updates: null, rosterChange: null, notRecorded: true,
            // On an event that confirms by email, the answer carries the same facts as a recorded
            // request, computed the same way from the selection alone.
            ...(confirmsByEmail ? { emailConfirmation: confirmationSummary(new Date()) } : {}),
            // The pending request stays as it was: nothing freed.
            releasedShiftIds: [],
          }
        }
        const replacedPending = confirmsByEmail
          ? await replacePendingSignupConfirmation(tx, { eventId, email, now: new Date(), reason: proven ? "proven" : "replaced", previous: pending })
          : { shiftIds: [] as string[], confirmationId: null }
        // Waiting for the address to be proven (#1253): hold the places provisionally, never send the
        // usual confirmation, and queue the one email with the link and the deadline. A shift that
        // was full with a waitlist enters nothing now: its rank is taken at the confirmation.
        if (confirmsByEmail && !proven) {
          const now = new Date()
          const waitlistShiftIds = placements.filter((p) => p.placement.status === "waiting").map((p) => p.shift.id)
          const heldPlacements = placements.filter((p): p is typeof p & { placement: { status: "active" | "requested" } } => p.placement.status === "active" || p.placement.status === "requested")
          const summary = confirmationSummary(now)
          const expiresAt = summary.expiresAt
          const token = newSignupConfirmationToken()
          const answerValues = Object.fromEntries([...answerCheck.values].filter(([id]) => questions.some((q) => q.id === id)))
          const confirmation = await tx.signupConfirmation.create({
            data: {
              eventId,
              volunteerId,
              email,
              firstName,
              lastName,
              phone: phone?.trim() || null,
              birthDate: birthDateValue ?? null,
              comment: comment ?? null,
              tokenHash: hashToken(token),
              expiresAt,
              charterAcceptedHash: charterHash,
              charterAcceptedAt,
              groupLinkId: groupLink?.id ?? null,
              waitlistShiftIds,
              ...(Object.keys(answerValues).length > 0 ? { answers: answerValues } : {}),
              rosterNameVisible: parsed.data.rosterNameVisible === true,
              // Without an answer, no version: a missing answer must not be read later as « anonyme ».
              rosterNoticeVersion: parsed.data.rosterNameVisible === undefined ? null : parsed.data.rosterNoticeVersion ?? null,
            },
            select: { id: true },
          })
          const created = []
          for (const { shift } of heldPlacements) {
            created.push(
              await tx.registration.create({
                data: {
                  // No personal link is sent before the confirmation (#285): the email's link is the
                  // only one, and the confirmation email carries this token once the place is firm.
                  linkEmailedAt: null,
                  eventId,
                  shiftId: shift.id,
                  volunteerId,
                  source: "public_form",
                  comment,
                  phone: phone?.trim() || null,
                  ...registrationToken.data(tokens.get(shift.id)!),
                  status: "unconfirmed",
                  waitingPosition: null,
                  charterAcceptedHash: charterHash,
                  charterAcceptedAt,
                  groupLinkId: groupLink?.id ?? null,
                  shiftShareLinkId: shiftShareLink?.id ?? null,
                  signupConfirmationId: confirmation.id,
                },
              })
            )
          }
          // « Venir chaque mardi » (#1921): kept with the request, nothing produced until the click.
          await createPendingSeries(tx, {
            eventId, volunteerId, signupConfirmationId: confirmation.id,
            slots: await seriesSlots(tx, eventId, seriesShiftIds),
            charterAcceptedHash: charterHash, charterAcceptedAt,
          })
          const confirmUrl = `${orgBaseUrl(event.organization.slug)}/confirmation/${encodeURIComponent(token)}`
          const expiresAtLabel = confirmationDeadlineLabel(expiresAt, timeZone) ?? dateText(expiresAt, "fr", { timeZone, dateStyle: "short", timeStyle: "short" })
          const outboxIds = await enqueueNotifications([{
            kind: "signup_email_confirmation",
            organizationId: event.organizationId,
            volunteerId,
            dedupeKey: `signup_email_confirmation:${confirmation.id}`,
            recipient: { email, name: `${firstName} ${lastName}` },
            data: {
              volunteerName: firstName,
              eventTitle: event.title,
              orgSlug: event.organization.slug,
              confirmUrl,
              expiresAt: expiresAtLabel,
              shifts: placements.map((p) => ({
                label: p.shift.label,
                roleName: p.shift.roleName,
                date: formatCalendarDay(p.shift.date),
                startTime: p.shift.startTime,
                endTime: p.shift.endTime,
                waitlist: p.placement.status === "waiting",
                requiresApproval: p.placement.status === "requested",
              })),
            },
          }], tx, { organizationId: event.organizationId })
          return {
            registrations: created,
            volunteerId,
            createdNow,
            matchErased,
            outboxIds,
            updates: null,
            rosterChange: null,
            emailConfirmation: summary,
            releasedShiftIds: replacedPending.shiftIds,
          }
        }
        // One INSERT for the whole selection (#1838), rows returned in the order given.
        const created = await tx.registration.createManyAndReturn({
          data: placements.map(({ shift, placement }) => ({
            linkEmailedAt: new Date(), // the confirmation email carries the link (#376)
            eventId,
            shiftId: shift.id,
            volunteerId,
            source: "public_form",
            comment,
            phone: phone?.trim() || null,
            ...registrationToken.data(tokens.get(shift.id)!),
            status: placement.status,
            waitingPosition: placement.status === "waiting" ? placement.waitingPosition : null,
            // Proof of acceptance (#569): same hash and instant for every registration this
            // sign-up creates.
            charterAcceptedHash: charterHash,
            charterAcceptedAt,
            groupLinkId: groupLink?.id ?? null,
            shiftShareLinkId: shiftShareLink?.id ?? null,
          })),
        })
        // Taking a shift removes a « Je ne peux pas » answer for it (#1303), in the same commit.
        await clearShiftDeclines(tx, volunteerId, created.map((r) => r.shiftId))
        // Shifts added to an event where the volunteer already holds a place or a request (#1191):
        // their confirmation joins one grouped email instead of one per sign-up. A first sign-up's
        // confirmation, with the personal link, still leaves at once.
        const grouped = groupsConfirmation(liveNow)
        const outboxIds = await enqueueNotifications(await buildNotifications(created, volunteerId, grouped, current), tx, { organizationId: event.organizationId })
        const activeCreated = created.filter((r) => r.status === "active")
        if (grouped && activeCreated.length > 0) {
          const dueId = await queueAddedShiftsConfirmation(tx, {
            volunteerId,
            organizationId: event.organizationId,
            recipient: { email, name: `${firstName} ${lastName}` },
            eventKind: event.kind,
            data: {
              volunteerName: `${firstName} ${lastName}`,
              eventTitle: event.title,
              orgSlug: event.organization.slug,
              confirmationMessage: event.confirmationMessage ?? undefined,
              cancelNotice: cancelPolicySentence(frenchCancelDeadline, event, event.organization.name),
              eventId,
            },
            registrationIds: activeCreated.map((r) => r.id),
            now: new Date(),
          })
          if (dueId) outboxIds.push(dueId)
        }
        // « Venir chaque mardi » without proof of the address (#1921): nothing stored; an email asks
        // the owner of the address to confirm it from their page, with the sign-up's other emails.
        if (!proven && seriesShiftIds.length > 0) {
          const ask = await seriesConfirmPayload(tx, {
            eventId, eventTitle: event.title, orgSlug: event.organization.slug, organizationId: event.organizationId,
            volunteer: { id: volunteerId, email, firstName, lastName }, registrations: created, shiftIds: seriesShiftIds, tokens,
          })
          if (ask) outboxIds.push(...await enqueueNotifications([ask], tx, { organizationId: event.organizationId }))
        }
        // Shift roster (#1068): the box counts only when the event offers it, and makes the name
        // visible only with proof of the address (the personal link, a member invite); otherwise
        // it waits for a confirmation from the personal page. Any sign-up without proof suspends an
        // earlier acceptance: the shifts just added may not be the person's.
        const rosterChange = await applySignupRosterChoice(tx, {
          eventId,
          volunteerId,
          requested: event.shiftRosterEnabled && parsed.data.rosterNameVisible === true,
          refused: event.shiftRosterEnabled && signupRosterRefused(parsed.data.rosterNameVisible, parsed.data.rosterNoticeVersion),
          verified: ownsEmail && !createdNow && !matchErased,
          minor: isKnownMinor(birthDateValue ?? null, event.startDate),
          noticeVersion: signupNoticeVersion(parsed.data.rosterNoticeVersion),
          now: new Date(),
        })
        // From the personal link (#1013): the member is the link's, locked and not erased. Only what
        // changed is written, as on the personal page (#997).
        if (personal && !createdNow && !matchErased) {
          const updates = await savePersonalChanges(tx, {
            eventId, volunteerId, event, stored: personal.stored, submitted: { firstName, lastName, phone }, raw: parsed.data.answers ?? {}, values: answerCheck.values, hidden: answerCheck.hidden,
          })
          return { registrations: created, volunteerId, createdNow, matchErased, outboxIds, updates, rosterChange, releasedShiftIds: replacedPending.shiftIds }
        }
        // Answers (#483): replaced only with proof the submitter owns the address, as for the
        // profile below; otherwise only missing answers are added (see planAnswerWrites).
        // An invite of an erased record proves nothing about the new one (#516).
        // Profile (name, phone, birth date) only with the proof checked above, under the same lock:
        // an anonymous submission must not rewrite an existing volunteer's name, phone or birth date.
        if (ownsEmail && !createdNow && !matchErased) {
          await tx.volunteer.update({
            where: { id: volunteerId },
            // Keep the profile's existing birthDate if this submission didn't provide one (most
            // registrations aren't age-gated), rather than clearing it.
            data: { firstName, lastName, phone, ...(birthDateValue ? { birthDate: birthDateValue } : {}) },
          })
        }
        const writes = planAnswerWrites(questions.map((q) => q.id), answerCheck.values, createdNow || (ownsEmail && !matchErased))
        for (const [questionId, values] of writes.replace) {
          await tx.questionAnswer.upsert({
            where: { questionId_volunteerId: { questionId, volunteerId } },
            create: { questionId, eventId, volunteerId, values },
            update: { values },
          })
        }
        // A follow-up (#1016) is added only when the member's stored parent answer, which an
        // unproven sign-up doesn't replace, shows it.
        const additions = writes.addMissing.length > 0 && questions.some((q) => q.parentId)
          ? consistentAdditions(questions, writes.addMissing, await storedAnswerMap(tx, eventId, volunteerId))
          : writes.addMissing
        if (additions.length > 0) {
          await tx.questionAnswer.createMany({
            data: additions.map(([questionId, values]) => ({ questionId, eventId, volunteerId, values })),
            skipDuplicates: true,
          })
        }
        if (writes.clear.length > 0) {
          await tx.questionAnswer.deleteMany({ where: { volunteerId, questionId: { in: writes.clear } } })
        }
        return { registrations: created, volunteerId, createdNow, matchErased, outboxIds, updates: null, rosterChange, releasedShiftIds: replacedPending.shiftIds }
      }, SIGNUP_TRANSACTION)
      break
    } catch (e) {
      // The member found before the transaction lost the submitted address meanwhile
      // (src/lib/signup-volunteer.ts): its proof, if any, is gone with it; without one, start again
      // without that match, as a sign-up arriving now would (twice at most, then the usual error).
      if (e instanceof SignupMatchMovedError) {
        if (ownsEmail) return refuse(staleLinkRefusal())
        if (attempt < SIGNUP_ATTEMPTS) { matchId = null; continue }
      }
      // Without proof of the address (AUTHZ-01): answered like any sign-up without proof, the owner
      // is told by email what was not recorded and why.
      if (e instanceof DuplicateError) return alreadyRegistered(e.volunteerId, eventId)
      if (e instanceof SignupRefusalError) return refuse(e.refusal)
      if (isSignupContention(e)) return refuse(busySignupRefusal())
      if (e instanceof ShiftFullError) return refuse(fullShift(e.shiftId, e.label))
      if (e instanceof RoleLimitError) {
        const { roleName: role, max, held, asked } = e.breach
        return refuse({ status: 409, body: { error: roleLimitMessage(e.breach), roleLimit: role, refusal: { code: "roleLimit", role, max, held, asked } } })
      }
      if (e instanceof OverlapError) return refuse(overlapWithExisting(e.label))
      if (e instanceof SignupWorkloadError) return NextResponse.json(signupWorkloadBody(e), { status: 409 })
      if (e instanceof StaleProofError) return refuse(staleLinkRefusal())
      if (e instanceof AssignedOnlyError) return refuse(invalidShiftsRefusal())
      if (isUniqueViolation(e)) {
        // Our transaction rolled back; the duplicate belongs to a volunteer that exists
        // independently of it (created before, or by a concurrent sign-up).
        const owner = await prisma.volunteer.findFirst({ where: { email: emailEqualsInsensitive(email), organizationId }, select: { id: true } })
        const step = uniqueViolationStep({ ownerFound: owner != null, ownsEmail, attempt })
        if (!owner || step === "refuse") return refuse(duplicateSignupRefusal())
        if (step === "already_registered") return alreadyRegistered(owner.id, eventId)
        // Without proof of the address, a member created meanwhile by a concurrent request: run
        // again with it, so the usual path decides and answers like every other unproven request.
        if (step === "retry") {
          matchId = owner.id
          if (confirmsByEmail) previousConfirmationShiftIds = await pendingSignupConfirmationShiftIds(eventId, email)
          continue
        }
        await sendSignupNotice({ volunteerId: owner.id, eventId, conflict: { kind: "duplicate", shift: null } })
        if (!confirmsByEmail) return unprovenAnswer()
        const summary = noticeConfirmationSummary(lastPlacements, shifts.map((s) => shiftStartsAt(s, timeZone)), new Date())
        return NextResponse.json(emailConfirmationAnswer(summary, timeZone), { status: 201 })
      }
      throw e
    }
  }

  return signupAfterCommit({
    outcome,
    event,
    eventId,
    organizationId,
    firstName,
    lastName,
    inviteToken,
    groupLink,
    tokens,
    timeZone,
    ownsEmail,
    seriesShiftIds,
  })
}

/** Step 1 (#1777): validate the request and load its public signup context before any write. */
async function prepareSignupPreflight(req: Request): Promise<SignupPreflightResult> {
  const rl = await rateLimit(getClientIp(req), "registrations", 20, 60 * 60 * 1000)
  if (!rl.ok) {
    return tooManyRequestsResponse("Trop de tentatives. Réessaie dans quelques minutes.", {
      refusal: { code: "tooMany" },
      headers: { "Retry-After": String(rl.retryAfter) },
    })
  }

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Quelque chose n'a pas marché. Recharge la page, puis réessaie.", refusal: { code: "unreadable" } satisfies SignupRefusalReason }, { status: 400 })
  // Over-long phone or comment (#1047): named, so a volunteer whose older phone came back
  // pre-filled knows what to shorten.
  const tooLong = tooLongSignupField(body ?? {})
  if (tooLong) return NextResponse.json({ error: tooLong.message, field: tooLong.field, refusal: tooLongProblem(tooLong.field) satisfies SignupRefusalReason }, { status: 400 })
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    const { status, body: refused } = unreadableFieldRefusal(parsed.error.issues.map((i) => i.path))
    return NextResponse.json({ ...refused, details: parsed.error.flatten() }, { status })
  }

  const { eventId, shiftIds, email, phone, birthDate, inviteToken } = parsed.data

  // The organisation of the request, as the proxy resolved it (its subdomain, or `?org=` where the
  // proxy honours it): an event of another organisation answers like an unknown one. Without the
  // header (apex host, page without `?org=`), the event id alone decides, as before.
  const orgSlug = req.headers.get(ORG_HEADER)
  const event = await prisma.event.findFirst({
    where: { id: eventId, publicStatus: "published", organization: { ...PUBLIC_ORG_WHERE, ...(orgSlug ? { slug: orgSlug } : {}) } },
    include: { organization: { select: { name: true, slug: true, timeZone: true, volunteerCharter: true, hasOrgInsurance: true, volunteerConventionEnabled: true } } },
  })
  if (!event) return NextResponse.json({ error: "Événement introuvable", refusal: { code: "notFound" } satisfies SignupRefusalReason }, { status: 404 })
  // The organisation may ask for no convention at all (#1468): then an acceptance is neither
  // required nor read, even from a page that still sends one.
  const conventionAsked = eventAsksConvention(event, event.organization)
  if (conventionAsked && body.charterAccepted !== true) {
    // A page opened before the checkbox was sent with the form doesn't send it at all: reloading
    // the page brings the current form. A page loaded while no convention was asked has no box
    // either; the same message says to reload.
    return NextResponse.json(
      { error: "Coche « J'ai lu et j'accepte la convention des bénévoles », puis confirme à nouveau. Si la case n'apparaît pas, recharge la page.", field: "charterAccepted", refusal: { code: "charter" } satisfies SignupRefusalReason },
      { status: 400 },
    )
  }
  const refuse = (r: SignupRefusal) => NextResponse.json(r.body, { status: r.status })
  const invalidShifts = () => refuse(invalidShiftsRefusal())

  // Share link for one shift (#1386): the sign-up is for exactly that shift and counts for the
  // link. An unknown, malformed or other event's code is ignored, like a group link's: the sign-up
  // follows the usual rules. A link that resolves is authoritative on the shift ids.
  const shareCode = parseShiftShareCode(parsed.data.shiftLinkCode)
  const shiftShareLink = shareCode
    ? await prisma.shiftShareLink.findFirst({
        where: { eventId, code: shareCode },
        select: { id: true, shiftId: true, acceptsAfterClose: true },
      })
    : null
  if (shiftShareLink && (shiftIds.length !== 1 || shiftIds[0] !== shiftShareLink.shiftId)) return invalidShifts()

  // Confirmation by email (#1253): off by default, including for existing events. Only then can a
  // previous pending request of this address hold places to free before this sign-up.
  const confirmsByEmail = event.requireEmailConfirmation === true
  const previousConfirmationShiftIds = confirmsByEmail ? await pendingSignupConfirmationShiftIds(eventId, email) : []

  // Registration window (#463). A shift share link created with « Accepter une inscription même si
  // les inscriptions de l'événement sont fermées » (option b) may go on after the close; its own
  // rule (shift open, not started, free place, event published and opened) is checked below, on
  // the shift read with its places, and again under the lock for the start.
  const windowRefusal = registrationWindowRefusal(event)
  if (windowRefusal && !(shiftShareLink?.acceptsAfterClose)) return refuse(windowRefusal)

  const phoneRefusal = requiredPhoneRefusal(event.requirePhone, phone)
  if (phoneRefusal) return refuse(phoneRefusal)

  const shifts = await prisma.shift.findMany({
    where: { id: { in: shiftIds }, eventId, status: { in: ["open"] } },
    // Counted only (#1840): the ids, never the rows with their comments, phones and tokens.
    include: { registrations: { where: { status: { in: [...OCCUPYING_STATUSES] } }, select: { id: true } } },
  })

  if (shifts.length !== shiftIds.length) return invalidShifts()

  // The settings of the roles asked for, from all their live shifts: a role is assigned by the
  // organisation only (#1145) or reserved (#470) as soon as one of its shifts is.
  const roleShifts = await prisma.shift.findMany({
    where: { eventId, roleName: { in: [...new Set(shifts.map((s) => s.roleName))] }, status: { not: "cancelled" } },
    select: { roleName: true, reservedTags: true, reservedQuestionId: true, reservedAnswers: true, assignedOnly: true },
  })
  // A role assigned by the organisation only (#1145) is never bookable here, invitation or personal
  // link included: its shifts answer as unknown ones, before any other check, so neither the
  // message nor a « full » or « past » refusal reveals the role.
  if (asksAssignedOnly(shifts, assignedOnlyRoles(roleShifts))) return invalidShifts()

  // Early, unlocked check for a friendly error — the authoritative one runs under lock below.
  // A full shift with a waitlist goes on: its registration is created with status "waiting".
  const timeZone = orgTimeZone(event.organization)
  // A shift share link (#1386) has its own rule, the same as the public page's: the shift is open,
  // has a free place (never a waitlist entry through the link) and has not started; the window
  // follows `acceptsAfterClose`. The start is checked again under the lock below.
  if (shiftShareLink) {
    const booking = shiftShareBooking({
      event,
      shift: shifts[0],
      occupied: shifts[0].registrations.length,
      acceptsAfterClose: shiftShareLink.acceptsAfterClose,
      now: new Date(),
      timeZone,
    })
    if (!booking.bookable) {
      if (booking.reason === "started") return refuse(shiftShareStartedRefusal(shifts[0].label))
      if (booking.reason === "full") return refuse(fullShift(shifts[0].id, shifts[0].label))
      if (booking.reason === "beyond_window") return refuse(notOpenYetRefusal(shifts[0].label, shiftOpensOn(shifts[0].date, event.openWeeksAhead!)))
      if (booking.reason === "not_yet" || booking.reason === "window_closed") return windowRefusal ? refuse(windowRefusal) : invalidShifts()
      return invalidShifts()
    }
  }
  const pastRefusal = pastShiftRefusal(shifts, new Date(), timeZone)
  if (pastRefusal) return refuse(pastRefusal)

  // With the confirmation option on, a full shift may be full only because of this very address's
  // pending request: the transaction replaces it before counting, so the authoritative full check
  // runs there (planPlacement), not here.
  if (!confirmsByEmail) {
    const fullRefusal = fullShiftRefusal(shifts)
    if (fullRefusal) return refuse(fullRefusal)
  }

  const selectionRefusal = selectionOverlapRefusal(shifts, event.overlapsAllowed)
  if (selectionRefusal) return refuse(selectionRefusal)

  // Roles reserved to members with a tag (#470): all the role's shifts count, see reservedRoleRefusal.
  const reserved = reservedRoles(roleShifts)
  const roleRefusal = await reservedRoleRefusal({
    shifts,
    reserved,
    email,
    loadInvite: async () => inviteToken
      ? prisma.memberInvite.findFirst({
          where: { ...linkToken.where(inviteToken), eventId },
          select: { volunteer: { select: { email: true, tags: true, active: true } } },
        })
      : null,
  })
  if (roleRefusal) return refuse(roleRefusal)

  // Share link per group (#947): the sign-up counts for the link of this event with that code. An
  // unknown, malformed or other event's code is ignored, never refused: the sign-up goes through.
  const groupCode = parseGroupCode(parsed.data.groupCode)
  const groupLink = groupCode
    ? await prisma.eventGroupLink.findFirst({ where: { eventId, code: groupCode }, select: { id: true, name: true } })
    : null

  // Custom questions (#483), checked here whatever the page did; stored with the registration.
  // Read now, kept only once the asked ones are known (#1140, below): the postes of the shifts
  // chosen, plus those the volunteer already holds when they come from their personal link.
  const eventQuestions = await prisma.eventQuestion.findMany({
    where: { eventId, archivedAt: null },
    select: { id: true, label: true, type: true, options: true, required: true, minValue: true, maxValue: true, parentId: true, showIfValues: true, displayScope: true, displayRoleNames: true },
  })

  // Minimum age (#192), authoritative: see minimumAgeRefusal.
  const ageRefusal = minimumAgeRefusal(shifts, birthDate)
  if (ageRefusal) return refuse(ageRefusal)

  return {
    parsed,
    event,
    conventionAsked,
    refuse,
    shiftShareLink,
    confirmsByEmail,
    previousConfirmationShiftIds,
    shifts,
    roleShifts,
    timeZone,
    groupLink,
    eventQuestions,
  }
}

/** Step 5 (#1777): handle the committed outcome, side effects and public response. */
async function signupAfterCommit({
  outcome,
  event,
  eventId,
  organizationId,
  firstName,
  lastName,
  inviteToken,
  groupLink,
  tokens,
  timeZone,
  ownsEmail,
  seriesShiftIds,
}: SignupAfterCommitInput): Promise<NextResponse> {
  const { registrations, volunteerId, matchErased, outboxIds, updates, rosterChange } = outcome
  // Replacing a pending request frees its places (#1253): offer each to the waitlist, exactly like
  // a cancellation. Capacity is checked under the shift's lock, so a shift taken again by this very
  // sign-up simply has no free spot to offer.
  for (const shiftId of new Set(outcome.releasedShiftIds ?? [])) {
    await promoteNextInWaitlist(shiftId).catch(reportError("waitlist.promote"))
  }
  if (outcome.notRecorded) {
    deliverAfterResponse(outboxIds)
    return outcome.emailConfirmation
      ? NextResponse.json(emailConfirmationAnswer(outcome.emailConfirmation, timeZone), { status: 201 })
      : unprovenAnswer()
  }
  if (outcome.emailConfirmation) {
    for (const reg of registrations) {
      await logEvent({
        eventId,
        actor: { type: "volunteer", id: volunteerId },
        action: "registration.confirmation_requested",
        entityType: "Registration",
        entityId: reg.id,
        changes: {
          shiftId: { from: null, to: reg.shiftId },
          status: { from: null, to: "unconfirmed" },
          source: { from: null, to: "public_form" },
          ...(groupLink ? { groupLink: { from: null, to: groupLink.name } } : {}),
        },
      })
    }
    deliverAfterResponse(outboxIds)
    return NextResponse.json(emailConfirmationAnswer(outcome.emailConfirmation, timeZone), { status: 201 })
  }
  if (matchErased) ownsEmail = false

  // The answers changed from the personal link (#1013): logged and told as from the personal page.
  if (updates && updates.answers.length > 0) {
    await recordAnswerChanges({
      event: { id: event.id, title: event.title, organizationId: event.organizationId },
      volunteerId,
      volunteerName: `${firstName} ${lastName}`,
      changes: updates.answers,
    })
  }

  // A volunteer registering is the organisation in use (#811): its space is still wanted.
  void touchOrgActivity(organizationId)

  // Clear tokens exist only in memory here (the DB keeps hash + encrypted copy, #290).
  const editToken = tokens.get(registrations[0].shiftId)!

  for (const reg of registrations) {
    await logEvent({
      eventId,
      actor: { type: "volunteer", id: volunteerId },
      action: reg.status === "waiting" ? "registration.waitlist_joined" : reg.status === "requested" ? "registration.requested" : "registration.created",
      entityType: "Registration",
      entityId: reg.id,
      changes: {
        shiftId: { from: null, to: reg.shiftId },
        source: { from: null, to: "public_form" },
        ...(groupLink ? { groupLink: { from: null, to: groupLink.name } } : {}),
      },
    })
  }

  if (rosterChange) await logRosterChange(eventId, volunteerId, rosterChange)

  // Mark the member invite as used (kept valid for re-visits per product
  // decision — only the first usage is timestamped).
  if (inviteToken) {
    await prisma.memberInvite
      .updateMany({
        where: { ...linkToken.where(inviteToken), eventId, usedAt: null },
        data: { usedAt: new Date() },
      })
      .catch(reportError("member_invite.mark_used"))
    // Change of mind (#558): registering from the same invite link clears a previous « pas
    // disponible », whether this is the first use or a later one. A later withdrawal of all
    // shifts does not set it back (product decision) — nothing here reacts to a cancellation.
    await prisma.memberInvite
      .updateMany({
        where: { ...linkToken.where(inviteToken), eventId, declinedAt: { not: null } },
        data: { declinedAt: null },
      })
      .catch(reportError("member_invite.clear_declined"))
  }

  const waitlistRegs = registrations.filter((r) => r.status === "waiting")
  const activeRegs = registrations.filter((r) => r.status === "active")
  const requestedRegs = registrations.filter((r) => r.status === "requested")

  // Stored with the registrations (#352); sent once this response is out, retried by the cron.
  deliverAfterResponse(outboxIds)

  const onWaitlist = waitlistRegs.length > 0 && activeRegs.length === 0 && requestedRegs.length === 0

  // Without proof of the address (AUTHZ-01): one answer, whatever happened to the sign-up (place,
  // waitlist, request, or not recorded at all); the emails say which.
  if (!ownsEmail) return unprovenAnswer()

  // « Venir chaque mardi » with the address proven (#1921): the series starts from the
  // registration just made; its other dates show on the confirmation and the personal page.
  const seriesDates = seriesShiftIds.length > 0
    ? await createSeriesAtSignup({ eventId, volunteerId, registrations, shiftIds: seriesShiftIds })
    : 0

  return NextResponse.json({
    success: true,
    // Only with proof of ownership (member invite, personal link).
    editToken,
    linkSentByEmail: false,
    confirmationMessage: activeRegs.length === 0 ? null : event.confirmationMessage,
    registrationCount: registrations.length,
    onWaitlist,
    waitlistShifts: waitlistRegs.length,
    // Requests waiting for the organizer's decision (#484), not places.
    requestedShifts: requestedRegs.length,
    activeShifts: activeRegs.length,
    ...(seriesShiftIds.length > 0 ? { seriesDates } : {}),
    // What the sign-up from the personal link saved (#1013), said by the confirmation.
    ...(updates ? { updated: { contact: updates.contact.map((c) => c.field), answers: updates.answers.length } satisfies SignupUpdates } : {}),
  }, { status: 201 })
}

type PersonalTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]

/** A member's stored answers on the event, by question id (#1016). */
async function storedAnswerMap(tx: PersonalTx, eventId: string, volunteerId: string): Promise<Map<string, string[]>> {
  const rows = await tx.questionAnswer.findMany({ where: { eventId, volunteerId }, select: { questionId: true, values: true } })
  return new Map(rows.filter((r) => r.values.length > 0).map((r) => [r.questionId, r.values]))
}

/**
 * What a sign-up from the personal link changes (#1013), inside the sign-up's transaction, once its
 * registrations exist:
 * - the name and phone that differ from what the form started from: the member's profile, and the
 *   phone of their live registrations on the event too, the one the personal page, the organisers
 *   and the sector leaders read first (`contactPhone`);
 * - the answers, with the personal page's rules (#997): only the questions sent are compared, and
 *   only while one of the volunteer's registrations on the event can still be withdrawn online
 *   (`answersEditState`, the new ones included). Otherwise, as an anonymous sign-up: only the
 *   answers the volunteer has not given yet are added.
 * Nothing is written when nothing changed.
 */
async function savePersonalChanges(tx: PersonalTx, input: {
  eventId: string
  volunteerId: string
  event: { cancelDeadlineDays: number | null; cancelDeadlineHours: number | null; organization: { timeZone: string | null } }
  stored: { firstName: string; lastName: string; phone: string | null }
  submitted: { firstName: string; lastName: string; phone?: string }
  raw: Record<string, unknown>
  values: Map<string, string[]>
  /** Follow-ups (#1016) the checked answers don't show: their stored answer is cleared. */
  hidden: string[]
}): Promise<{ contact: ContactChange[]; answers: AnswerChange[] }> {
  const { eventId, volunteerId } = input
  const contact = contactChanges(input.stored, { ...input.submitted, phone: input.submitted.phone ?? "" })
  if (contact.length > 0) {
    const value = (f: ContactChange["field"]) => contact.find((c) => c.field === f)?.to
    const profile: { firstName?: string; lastName?: string; phone?: string | null } = {}
    if (contact.some((c) => c.field === "firstName")) profile.firstName = value("firstName")!
    if (contact.some((c) => c.field === "lastName")) profile.lastName = value("lastName")!
    if (contact.some((c) => c.field === "phone")) profile.phone = value("phone") ?? null
    await tx.volunteer.update({ where: { id: volunteerId }, data: profile })
    if ("phone" in profile) {
      await tx.registration.updateMany({ where: { volunteerId, eventId, status: { in: [...LIVE_STATUSES] } }, data: { phone: profile.phone } })
    }
  }

  const live = await tx.registration.findMany({
    where: { volunteerId, eventId, status: { in: [...LIVE_STATUSES] } },
    select: { status: true, shift: { select: { date: true, startTime: true, endTime: true, roleName: true } } },
  })
  // The questions asked for the postes held now, the new shifts included (#1140); the others keep
  // their stored answer untouched.
  const questions = askedQuestions(await tx.eventQuestion.findMany(myAnswersQuery(eventId, volunteerId)), live.map((r) => r.shift.roleName))
  const edit = answersEditState({ registrations: live, setting: input.event, timeZone: orgTimeZone(input.event.organization), now: new Date() })
  if (!edit.allowed) {
    const stored = storedAnswers(questions)
    const missing = consistentAdditions(questions, [...input.values].filter(([id]) => !stored.has(id)), stored)
    if (missing.length > 0) {
      await tx.questionAnswer.createMany({ data: missing.map(([questionId, values]) => ({ questionId, eventId, volunteerId, values })), skipDuplicates: true })
    }
    return { contact, answers: [] }
  }
  const submitted = new Set(questions.filter((q) => Object.hasOwn(input.raw, q.id)).map((q) => q.id))
  // Judged again against the stored answers of the questions the form left out (#1016): a
  // follow-up whose parent wasn't sent follows the stored parent answer.
  const recheck = checkAnswers(questions, input.raw, { keep: storedAnswers(questions) })
  const { values, hidden } = recheck.ok ? recheck : { values: input.values, hidden: input.hidden }
  const answers = answerChanges(questions, new Set([...submitted, ...hidden]), values)
  await writeAnswerChanges(tx, { eventId, volunteerId, changes: answers })
  return { contact, answers }
}

/**
 * A sign-up without proof of the address (AUTHZ-01, #285): the same answer whether it was recorded
 * (place, waitlist, request) or refused because of the address's own registrations. The emails say
 * which: the confirmation, or the notice to the owner (src/lib/signup-notice.ts).
 */
function unprovenAnswer() {
  return NextResponse.json({ success: true, editToken: null, linkSentByEmail: true, received: true }, { status: 201 })
}

/** Unknown, closed or not public (#1145): one answer for all, which reveals no role. */
const INVALID_SHIFTS = "Un ou plusieurs créneaux sont invalides ou fermés. Recharge la page."
const invalidShiftsRefusal = (): SignupRefusal => ({ status: 409, body: { error: INVALID_SHIFTS, refusal: { code: "invalidShifts" } } })

const SIGNUP_WORKLOAD_LEAD = "Avec ces créneaux, ton programme serait trop chargé ou manquerait de pauses."

function signupWorkloadBody(e: SignupWorkloadError) {
  const v = e.verdict
  // Without proof of the address, details only for what the submission alone shows (Codex, lot 2:
  // and only from public inputs): never a person's own limits, nor an age read from their record.
  const publicFinding = (f: WorkloadFinding) => f.scope !== "personal" && (f.scope !== "minor" || e.typedBirthDate)
  if (v.reason === "findings" && !e.proven && !v.findings.every((f) => publicFinding(f) && reproducibleFrom(f, e.submitted, v.policy, { birthDate: e.person?.birthDate }))) {
    return { error: WORKLOAD_PRIVATE_REFUSAL, code: "workload" as const, workload: [] as string[], refusal: { code: "workload", reason: "private" } satisfies WorkloadRefusal }
  }
  return { ...workloadRefusalBody(v, SIGNUP_WORKLOAD_LEAD), refusal: workloadRefusalOf(v) }
}

/**
 * "Already registered" (#285): never answers with the existing registration's editToken — the
 * submitter may not be that volunteer. The owner gets their management link by email instead
 * (throttled per volunteer, so the form can't be used to flood their inbox), whatever the status
 * of their registration: the personal page shows waitlisted and offered places too.
 *
 * The answer is the same in every case (#1047): status of the existing registration, email sent
 * or throttled. Only the duplicate itself is still told apart from a new sign-up.
 */
async function alreadyRegistered(volunteerId: string, eventId: string) {
  // An active registration or a request first, as before; else the waitlisted / offered place.
  const reg = await prisma.registration.findFirst({
    where: { volunteerId, eventId, status: { in: [...COMMITTED_STATUSES] } },
    include: linkTargetInclude,
  }) ?? await prisma.registration.findFirst({
    where: { volunteerId, eventId, status: { in: [...LIVE_STATUSES] } },
    include: linkTargetInclude,
    orderBy: { createdAt: "desc" },
  })
  if (reg?.volunteer.email && (await rateLimit(volunteerId, "reg-link-resend", 3, 60 * 60 * 1000)).ok) {
    const name = `${reg.volunteer.firstName} ${reg.volunteer.lastName}`
    const result = await sendNotification({
      kind: "registration_link_resend",
      recipient: { email: reg.volunteer.email, name },
      volunteerId,
      organizationId: reg.event.organizationId,
      data: { volunteerName: name, eventTitle: reg.event.title, orgSlug: reg.event.organization.slug, editToken: registrationToken.reveal(reg) },
    }).catch((e) => {
      reportError("notification.registration_link_resend")(e)
      return { ok: false }
    })
    // The personal page shows when the link was last emailed: only once it actually went out.
    if (result.ok) {
      await prisma.registration.updateMany({ where: { volunteerId, eventId, status: { in: [...LIVE_STATUSES] } }, data: { linkEmailedAt: new Date() } })
    }
  }
  const { body, status } = duplicateSignupRefusal()
  return NextResponse.json(body, { status })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Handover of a series (#1923, lot 5d), server only. The rules are in src/lib/series-handover.ts.
 *
 * The holder proposes from their personal link: an address, never a member picked from a list.
 * Nothing tells them whether the address is a member's. The person opens the emailed link, which
 * proves the address, reads the dates and accepts. At that moment, in one transaction:
 *
 * - the shifts are locked as a sign-up locks them (workload, shifts), then the two people, then the
 *   series and the proposal;
 * - the holder's confirmed places that pass are cancelled, with no waitlist promotion: the place
 *   is the person's the same instant;
 * - the person's places are planned through the sign-up's own checks (src/lib/signup-transaction.ts:
 *   already there, overlap, limit per poste, places, workload) plus the poste's reserved tags,
 *   answers and minimum age, as series production does. A single refusal rolls everything back;
 * - new registrations are created for the person (their own token: the holder's personal link
 *   never changes hands), a new series starts for them and the holder's stops.
 *
 * A savepoint lets the same transaction judge, then undo the trial when only a preview is asked
 * or an organiser must decide first: what the person reads is exactly what would happen.
 */

import { eventKindOf, type EventKind } from "@/lib/event-kind"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { generateToken } from "@/lib/utils"
import { hashToken } from "@/lib/token-hash"
import { registrationToken } from "@/lib/token-vault"
import { isValidEmailAddress, normalizeEmail } from "@/lib/email-address"
import { LIVE_STATUSES, ShiftFullError } from "@/lib/registration-capacity"
import { RoleLimitError } from "@/lib/role-limit"
import { minimumAgeRefusal } from "@/lib/signup-eligibility"
import { memberMayTake, reservedRoles } from "@/lib/role-reservation"
import { answerConditionProblems, reservedAnswerConditions } from "@/lib/role-answer"
import { orgTimeZone } from "@/lib/time-zone"
import { orgLinksOpen } from "@/lib/org-lifecycle"
import { clearShiftDeclines } from "@/lib/shift-decline-clear"
import { logEvent, type LogActor } from "@/lib/event-log"
import { logOrgEvent } from "@/lib/org-log"
import { queueHandoverOutcome } from "@/lib/series-handover-mail"
import { reportError } from "@/lib/report-error"
import { retryOnConflict } from "@/lib/db-conflict"
import { endSwapsIn } from "@/lib/shift-swap-server"
import { withdrawRegistration } from "@/lib/volunteer-withdraw-server"
import { lockSignupVolunteer, SignupMatchMovedError } from "@/lib/signup-volunteer"
import {
  AssignedOnlyError, DuplicateError, OverlapError, SignupRefusalError, SignupWorkloadError,
  judgeSignupWorkload, lockSignupShifts, planSignupPlacements,
} from "@/lib/signup-transaction"
import { dayKey } from "@/lib/registration-series"
import { localDay } from "@/lib/day-of"
import { askedQuestions } from "@/lib/question-scope"
import { isVolunteerConventionAsked, resolveCharterText } from "@/lib/volunteer-charter"
import { hashCharterText } from "@/lib/charter-hash"
import { asksNothing, handoverNeeds, readHandoverProfile, type HandoverGiven, type HandoverNeeds, type HandoverProfileError, type HandoverProfileInput } from "@/lib/series-handover-profile"
import {
  HANDOVER_APPROVAL_MS, HANDOVER_LIVE_STATUSES, HANDOVER_PROPOSALS_PER_DAY, acceptedDateOf, decisionKeepsTerms, handoverExpiry,
  handoverNeedsApproval, handoverTermsHash, readAcceptedTerms, splitHandoverDates, type HandoverRefusal,
} from "@/lib/series-handover"

type Tx = Prisma.TransactionClient

const isUniqueViolation = (e: unknown) => (e as { code?: unknown })?.code === "P2002"

const EVENT_SELECT = {
  id: true, organizationId: true, overlapsAllowed: true, shiftSwapsApproval: true, publicStatus: true,
  cancelDeadlineDays: true, cancelDeadlineHours: true, requirePhone: true,
  organization: { select: { timeZone: true, active: true, suspendedAt: true, volunteerConventionEnabled: true, volunteerCharter: true, hasOrgInsurance: true } },
} as const

/** A suspended or closed organisation, or an archived event: no handover step at all. */
const handoversClosed = (event: { publicStatus: string; organization: { active: boolean; suspendedAt: Date | null } }) =>
  !orgLinksOpen(event.organization) || event.publicStatus === "archived"

const REG_SELECT = {
  id: true, status: true, shiftId: true,
  shift: { select: { id: true, date: true, startTime: true, endTime: true, label: true, roleName: true, minAge: true } },
} as const

// ── Proposal, withdrawal, refusal ──────────────────────────────────────────

export type ProposeResult =
  | { kind: "not_found" }
  | { kind: "invalid_email" }
  | { kind: "own_address" }
  | { kind: "exists" }
  | { kind: "nothing_ahead" }
  | { kind: "too_many" }
  | { kind: "proposed"; id: string; token: string; expiresAt: Date; recipientEmail: string; days: string[] }

/**
 * The holder proposes their series to an address. The same answer whether or not the address is a
 * member's: the address is only where the link goes. Emailing it is the caller's job (the token is
 * returned once, never stored in clear).
 */
export async function proposeHandover(input: { volunteerId: string; eventId: string; seriesId: string; email: string; now: Date }): Promise<ProposeResult> {
  const { volunteerId, eventId, seriesId, now } = input
  const email = normalizeEmail(input.email)
  if (!isValidEmailAddress(email)) return { kind: "invalid_email" }
  const series = await prisma.registrationSeries.findFirst({
    where: { id: seriesId, volunteerId, eventId, status: "active" },
    select: { id: true, volunteer: { select: { email: true } }, event: { select: EVENT_SELECT } },
  })
  if (!series || handoversClosed(series.event)) return { kind: "not_found" }
  if (series.volunteer.email && normalizeEmail(series.volunteer.email) === email) return { kind: "own_address" }
  const regs = await prisma.registration.findMany({ where: { seriesId, volunteerId, status: { in: [...LIVE_STATUSES] } }, select: REG_SELECT })
  const split = splitHandoverDates(regs, series.event, orgTimeZone(series.event.organization), now)
  if (split.transfer.length === 0) return { kind: "nothing_ahead" }
  // A propose-withdraw loop must not turn the link into a mailer: a cap per holder, every outcome counted.
  const recent = await prisma.seriesHandover.count({ where: { volunteerId, createdAt: { gt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } } })
  if (recent >= HANDOVER_PROPOSALS_PER_DAY) return { kind: "too_many" }

  const token = generateToken()
  const expiresAt = handoverExpiry(now)
  let id: string
  try {
    ({ id } = await prisma.seriesHandover.create({
      // createdAt from the same clock as the daily cap above.
      data: { eventId, seriesId, volunteerId, recipientEmail: email, tokenHash: hashToken(token), expiresAt, createdAt: now },
      select: { id: true },
    }))
  } catch (e) {
    if (isUniqueViolation(e)) return { kind: "exists" }
    throw e
  }
  return { kind: "proposed", id, token, expiresAt, recipientEmail: email, days: split.transfer.map((r) => dayKey(r.shift.date)) }
}

/** The holder takes back a proposal still waiting (for the person or an organiser). */
export async function withdrawHandover(input: { volunteerId: string; eventId: string; handoverId: string; now: Date }): Promise<boolean> {
  const { count } = await prisma.seriesHandover.updateMany({
    where: { id: input.handoverId, volunteerId: input.volunteerId, eventId: input.eventId, status: { in: [...HANDOVER_LIVE_STATUSES] } },
    data: { status: "withdrawn", endedAt: input.now, endReason: "withdrawn" },
  })
  if (count > 0) await queueHandoverOutcome({ handoverId: input.handoverId, notice: { kind: "ended", outcome: "withdrawn", to: ["recipient"] }, now: input.now })
  return count > 0
}

/** The person declines from their link. */
export async function refuseHandover(input: { token: string; now: Date }): Promise<boolean> {
  const h = await prisma.seriesHandover.findUnique({ where: { tokenHash: hashToken(input.token) }, select: { id: true } })
  if (!h) return false
  const { count } = await prisma.seriesHandover.updateMany({
    where: { id: h.id, status: "open", expiresAt: { gt: input.now } },
    data: { status: "refused", endedAt: input.now, endReason: "refused" },
  })
  if (count > 0) await queueHandoverOutcome({ handoverId: h.id, notice: { kind: "ended", outcome: "refused", to: ["holder"] }, now: input.now })
  return count > 0
}

/**
 * Proposals nobody answered in time, and accepted ones no organiser decided on within two weeks
 * (the hourly job). The first tells the holder; the second both people, who both waited.
 */
export async function expireHandovers(now: Date): Promise<number> {
  const due = await prisma.seriesHandover.findMany({ where: { status: { in: ["open", "approval"] }, expiresAt: { lte: now } }, select: { id: true, status: true } })
  let count = 0
  for (const { id, status } of due) {
    // One by one, on the status read: one accepted or decided meanwhile is not expired, and gets no email.
    const done = await prisma.seriesHandover.updateMany({
      where: { id, status, expiresAt: { lte: now } },
      data: { status: "expired", endedAt: now, endReason: status === "approval" ? "approval_expired" : "expired" },
    })
    if (done.count === 0) continue
    count++
    await queueHandoverOutcome({
      handoverId: id,
      notice: status === "approval"
        ? { kind: "ended", outcome: "approval_expired", to: ["recipient", "holder"] }
        : { kind: "ended", outcome: "expired", to: ["holder"] },
      now,
    })
  }
  return count
}

// ── The transfer, judged under lock ────────────────────────────────────────

/** What the person typed on the page (src/lib/series-handover-profile.ts), checked here. */
export type HandoverProfile = HandoverProfileInput

export type HandoverDays = { transfer: string[]; kept: string[]; dropped: string[] }

type Mode =
  | { kind: "preview"; profile: HandoverProfile | null }
  | { kind: "accept"; profile: HandoverProfile | null; termsHash: string; charter: { hash: string; at: Date } | null }

  | { kind: "decide"; adminId: string }

type Outcome =
  | { kind: "gone"; seriesStopped?: boolean }
  /** Something to give first, or what was given is wrong (`errors`, empty when nothing was sent). */
  | { kind: "needs_profile"; needs: HandoverNeeds; errors: HandoverProfileError[] }
  | { kind: "new_terms"; days: HandoverDays; termsHash: string }
  | { kind: "refused"; reason: HandoverRefusal; days: HandoverDays }
  | { kind: "preview"; days: HandoverDays; termsHash: string; needsApproval: boolean }
  | { kind: "approval"; days: HandoverDays }
  /** `personalToken`: the clear token of one of the person's new registrations, for their personal page. */
  | { kind: "applied"; days: HandoverDays; newSeriesId: string; recipientId: string; dropped: string[]; personalToken: string }

/** Thrown to roll the trial back while keeping its result. */
class Rollback extends Error {
  constructor(readonly outcome: Outcome) {
    super("handover rollback")
  }
}

function refusalOf(e: unknown): HandoverRefusal | null {
  if (e instanceof ShiftFullError) return "full"
  if (e instanceof OverlapError) return "overlap"
  if (e instanceof RoleLimitError) return "role_limit"
  if (e instanceof SignupWorkloadError) return "workload"
  if (e instanceof AssignedOnlyError) return "assigned_only"
  if (e instanceof DuplicateError) return "already_on_shift"
  if (e instanceof SignupRefusalError) return "closed"
  return null
}

type Loaded = {
  id: string; eventId: string; seriesId: string; volunteerId: string; recipientEmail: string; recipientId: string | null
  status: string; expiresAt: Date; termsHash: string | null; acceptedTerms?: unknown; charterAcceptedHash: string | null; charterAcceptedAt: Date | null
  event: {
    id: string; organizationId: string; overlapsAllowed: boolean; shiftSwapsApproval: boolean; publicStatus: string; cancelDeadlineDays: number | null; cancelDeadlineHours: number | null; requirePhone: boolean
    organization: { timeZone: string | null; active: boolean; suspendedAt: Date | null; volunteerConventionEnabled: boolean; volunteerCharter: string | null; hasOrgInsurance: boolean }
  }
}

type DbRead = Pick<Tx, "eventQuestion" | "questionAnswer">

/**
 * What the person must give, for the postes that pass and their record as it is (null: no record,
 * or one created by this very handover). `stored`: their answers to the asked questions.
 */
async function profileNeeds(db: DbRead, h: Loaded, record: { id: string; phone: string | null; birthDate: Date | null } | null, shifts: { roleName: string; minAge: number | null }[]) {
  const eventQuestions = await db.eventQuestion.findMany({
    where: { eventId: h.eventId, archivedAt: null },
    select: { id: true, label: true, type: true, options: true, required: true, minValue: true, maxValue: true, parentId: true, showIfValues: true, displayScope: true, displayRoleNames: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  })
  const asked = askedQuestions(eventQuestions, shifts.map((s) => s.roleName))
  const rows = record && asked.length > 0
    ? await db.questionAnswer.findMany({ where: { volunteerId: record.id, questionId: { in: asked.map((q) => q.id) } }, select: { questionId: true, values: true } })
    : []
  const stored = new Map(rows.filter((r) => r.values.length > 0).map((r) => [r.questionId, r.values]))
  const needs = handoverNeeds({
    record, requirePhone: h.event.requirePhone, roles: shifts, asked, answered: new Set(stored.keys()),
    conventionAsked: isVolunteerConventionAsked(h.event.organization.volunteerConventionEnabled),
  })
  return { needs, asked, stored }
}

/** The profile checked: what to write, or the outcome that asks for it again. */
function judgeProfile(ctx: Awaited<ReturnType<typeof profileNeeds>>, input: HandoverProfile | null): { ok: true; given: HandoverGiven } | { ok: false; outcome: Outcome } {
  if (!input) {
    if (asksNothing(ctx.needs)) return { ok: true, given: { firstName: null, lastName: null, phone: null, birthDate: null, answers: new Map() } }
    return { ok: false, outcome: { kind: "needs_profile", needs: ctx.needs, errors: [] } }
  }
  const read = readHandoverProfile(ctx.needs, ctx.asked, ctx.stored, input)
  return read.ok ? { ok: true, given: read.given } : { ok: false, outcome: { kind: "needs_profile", needs: ctx.needs, errors: read.errors } }
}

async function runHandover(h: Loaded, mode: Mode, now: Date): Promise<Outcome> {
  const { eventId, seriesId } = h
  const timeZone = orgTimeZone(h.event.organization)
  // Already over as loaded: said at once, before asking a newcomer for their name. Read again
  // under the lock below, which decides.
  if (h.status !== (mode.kind === "decide" ? "approval" : "open") || (mode.kind !== "decide" && h.expiresAt.getTime() <= now.getTime())) return { kind: "gone" }
  // The person's record found before the transaction, as the sign-up does; read again under lock.
  const known = h.recipientId
    ? await prisma.volunteer.findUnique({ where: { id: h.recipientId }, select: { id: true, phone: true, birthDate: true } })
    : await prisma.volunteer.findFirst({
        where: { organizationId: h.event.organizationId, email: { equals: h.recipientEmail, mode: "insensitive" }, erasedAt: null, mergedIntoId: null },
        select: { id: true, phone: true, birthDate: true },
      })
  const profile = mode.kind === "decide" ? null : mode.profile
  // What to ask, judged before any lock on the dates as loaded; judged again under the lock below.
  // A record created under the lock takes only what this check validated.
  let validated: HandoverGiven | null = null
  if (mode.kind !== "decide") {
    const regs = await prisma.registration.findMany({ where: { seriesId, volunteerId: h.volunteerId, status: { in: [...LIVE_STATUSES] } }, select: REG_SELECT })
    const transfer = splitHandoverDates(regs, h.event, timeZone, now).transfer
    if (transfer.length > 0) {
      const judged = judgeProfile(await profileNeeds(prisma, h, known, transfer.map((r) => r.shift)), profile)
      if (!judged.ok) return judged.outcome
      validated = judged.given
    }
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ status: string; expiresAt: Date }[]>`SELECT status, "expiresAt" FROM "SeriesHandover" WHERE id = ${h.id} FOR UPDATE`
      const wanted = mode.kind === "decide" ? "approval" : "open"
      if (!row || row.status !== wanted || (mode.kind !== "decide" && row.expiresAt.getTime() <= now.getTime())) return { kind: "gone" }
      // The organisation and the event as they are now: a suspension or an archiving committed
      // after the proposal was loaded stops every step.
      const state = await tx.event.findUnique({ where: { id: eventId }, select: { publicStatus: true, organization: { select: { active: true, suspendedAt: true } } } })
      if (!state || handoversClosed(state)) return { kind: "gone" }

      const regs = await tx.registration.findMany({ where: { seriesId, volunteerId: h.volunteerId, status: { in: [...LIVE_STATUSES] } }, select: REG_SELECT })
      const split = splitHandoverDates(regs, h.event, timeZone, now)
      const days: HandoverDays = {
        transfer: split.transfer.map((r) => dayKey(r.shift.date)),
        kept: split.kept.map((r) => dayKey(r.shift.date)),
        dropped: split.dropped.map((r) => dayKey(r.shift.date)),
      }
      const termsHash = handoverTermsHash(seriesId, split.transfer.map(acceptedDateOf))
      if (split.transfer.length === 0) return { kind: "refused", reason: "nothing_ahead", days }
      if (mode.kind === "accept" && mode.termsHash !== termsHash) return { kind: "new_terms", days, termsHash }
      if (mode.kind === "decide") {
        // What was agreed, date by date, always decides when stored: a weekly series moves while
        // an organiser takes their time, and only that is allowed. Without it, the strict hash.
        const accepted = readAcceptedTerms(h.acceptedTerms)
        const current = { transfer: split.transfer.map(acceptedDateOf), keptIds: split.kept.map((r) => r.id) }
        const keeps = accepted ? decisionKeepsTerms(accepted, current, localDay(now, timeZone)) : h.termsHash === termsHash
        if (!keeps) throw new Rollback({ kind: "refused", reason: "closed", days })
      }

      // Locks, the sign-up's order: workload and shifts, then people, then the series.
      const shifts = split.transfer.map((r) => ({ id: r.shift.id }))
      let locked
      try {
        locked = await lockSignupShifts(tx, { eventId, shifts, lockIds: shifts.map((s) => s.id), shiftShareLink: null, timeZone })
      } catch (e) {
        const reason = refusalOf(e)
        if (reason) return { kind: "refused", reason, days }
        throw e
      }
      const { current, workloadGate } = locked

      const holderLock = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Volunteer" WHERE id = ${h.volunteerId} AND "erasedAt" IS NULL AND "mergedIntoId" IS NULL FOR UPDATE`
      if (holderLock.length === 0) return { kind: "refused", reason: "member_gone", days }
      let recipientId: string
      let createdNow: boolean
      try {
        ;({ volunteerId: recipientId, createdNow } = await lockSignupVolunteer(tx, {
          existingId: known?.id ?? null,
          organizationId: h.event.organizationId,
          email: h.recipientEmail,
          // Only the name validated before the lock; empty when none was asked (a record found then),
          // which the check just below refuses. The phone is written after that check.
          create: { firstName: validated?.firstName ?? "", lastName: validated?.lastName ?? "" },
        }))
      } catch (e) {
        if (e instanceof SignupMatchMovedError) return { kind: "refused", reason: "member_gone", days }
        throw e
      }
      if (recipientId === h.volunteerId) return { kind: "refused", reason: "member_gone", days }
      const [member] = await tx.$queryRaw<{ active: boolean; tags: string[]; birthDate: Date | null; phone: string | null; mergedIntoId: string | null }[]>`
        SELECT active, tags, "birthDate", phone, "mergedIntoId" FROM "Volunteer" WHERE id = ${recipientId}`
      if (!member || member.mergedIntoId) return { kind: "refused", reason: "member_gone", days }
      // The profile, judged on the record as locked (a record created here counts as none), then
      // written before the trial: kept when the handover waits for an organiser, gone with a preview.
      if (mode.kind !== "decide") {
        const judged = judgeProfile(await profileNeeds(tx, h, createdNow ? null : { id: recipientId, phone: member.phone, birthDate: member.birthDate }, current), profile)
        if (!judged.ok) throw new Rollback(judged.outcome)
        const g = judged.given
        const update = {
          ...(g.phone && !member.phone?.trim() ? { phone: g.phone } : {}),
          ...(g.birthDate && !member.birthDate ? { birthDate: new Date(g.birthDate) } : {}),
        }
        if (Object.keys(update).length > 0) await tx.volunteer.update({ where: { id: recipientId }, data: update })
        if (g.birthDate && !member.birthDate) member.birthDate = new Date(g.birthDate)
        if (g.answers.size > 0) {
          await tx.questionAnswer.createMany({ data: [...g.answers].map(([questionId, values]) => ({ questionId, eventId, volunteerId: recipientId, values })), skipDuplicates: true })
        }
      }

      const [series] = await tx.$queryRaw<{ status: string; volunteerId: string; recurrenceId: string | null; startTime: string; untilDay: Date | null; reminderMode: string | null }[]>`
        SELECT status, "volunteerId", "recurrenceId", "startTime", "untilDay", "reminderMode" FROM "RegistrationSeries" WHERE id = ${seriesId} FOR UPDATE`
      // Stopped or moved meanwhile: nothing of this trial is kept (a record created above included).
      if (!series || series.status !== "active" || series.volunteerId !== h.volunteerId || !series.recurrenceId) throw new Rollback({ kind: "gone", seriesStopped: true })
      const theirs = await tx.registrationSeries.findFirst({
        where: { volunteerId: recipientId, recurrenceId: series.recurrenceId, startTime: series.startTime, status: "active" },
        select: { id: true },
      })
      if (theirs) throw new Rollback({ kind: "refused", reason: "already_series", days })
      // A declared absence on a date to take over (#1923): no handover; nothing overrides it here.
      const absences = await tx.volunteerAbsence.findMany({ where: { volunteerId: recipientId, untilDay: { gte: new Date(Math.min(...current.map((s) => s.date.getTime()))) } }, select: { fromDay: true, untilDay: true } })
      if (current.some((s) => absences.some((a) => a.fromDay.getTime() <= s.date.getTime() && s.date.getTime() <= a.untilDay.getTime()))) {
        throw new Rollback({ kind: "refused", reason: "absent", days })
      }

      // The trial: everything below is undone unless the handover is applied now.
      await tx.$executeRaw`SAVEPOINT handover_trial`
      const ids = split.transfer.map((r) => r.id)
      const { count } = await tx.registration.updateMany({ where: { id: { in: ids }, status: "active" }, data: { status: "cancelled" } })
      if (count !== ids.length) throw new Rollback({ kind: "new_terms", days, termsHash })

      // The poste's rules for the person, as series production reads them (#470, #962, #869).
      const roleNames = [...new Set(current.map((s) => s.roleName))]
      const roleShifts = await tx.shift.findMany({
        where: { eventId, roleName: { in: roleNames }, status: { not: "cancelled" } },
        select: { roleName: true, reservedTags: true, reservedQuestionId: true, reservedAnswers: true },
      })
      const reserved = reservedRoles(roleShifts)
      if (current.some((s) => { const tags = reserved.get(s.roleName); return tags && !(member.active && memberMayTake(member.tags, tags)) })) {
        throw new Rollback({ kind: "refused", reason: "reserved", days })
      }
      const conditions = reservedAnswerConditions(roleShifts)
      if (conditions.size > 0) {
        const stored = await tx.questionAnswer.findMany({ where: { eventId, volunteerId: recipientId }, select: { questionId: true, values: true } })
        const answers = new Map(stored.filter((a) => a.values.length > 0).map((a) => [a.questionId, a.values]))
        if (answerConditionProblems(current, conditions, answers).length > 0) throw new Rollback({ kind: "refused", reason: "reserved", days })
      }
      if (minimumAgeRefusal(current, member.birthDate ? dayKey(member.birthDate) : undefined)) throw new Rollback({ kind: "refused", reason: "minimum_age", days })

      let planned
      try {
        planned = await planSignupPlacements(tx, {
          eventId, volunteerId: recipientId, shiftIds: current.map((s) => s.id), current, proven: true, notPending: {},
          hiddenRoles: new Set(), overlapsAllowed: h.event.overlapsAllowed, viaShiftShareLink: false,
        })
        await judgeSignupWorkload(tx, {
          eventId, volunteerId: recipientId, workloadGate, placements: planned.placements, liveNow: planned.liveNow,
          proven: true, createdNow: false, birthDateValue: member.birthDate ?? undefined,
        })
      } catch (e) {
        const reason = refusalOf(e)
        if (reason) throw new Rollback({ kind: "refused", reason, days })
        throw e
      }
      // The place freed above is the person's: a waitlist entry here means it went elsewhere.
      if (planned.placements.some((p) => p.placement.status === "waiting")) throw new Rollback({ kind: "refused", reason: "full", days })
      const anyRequested = planned.placements.some((p) => p.placement.status === "requested")
      const needsApproval = mode.kind !== "decide" && handoverNeedsApproval({ eventApproval: h.event.shiftSwapsApproval, anyRequested })

      if (mode.kind === "preview") throw new Rollback({ kind: "preview", days, termsHash, needsApproval })
      if (needsApproval) {
        // Keeps the person's record and their agreement; the places stay the holder's meanwhile.
        await tx.$executeRaw`ROLLBACK TO SAVEPOINT handover_trial`
        await tx.seriesHandover.update({
          where: { id: h.id },
          data: {
            status: "approval", recipientId, acceptedAt: now, termsHash,
            acceptedTerms: { transfer: split.transfer.map(acceptedDateOf) },
            // An organiser has two weeks; then it ends, and the holder may propose again.
            expiresAt: new Date(now.getTime() + HANDOVER_APPROVAL_MS),
            charterAcceptedHash: mode.kind === "accept" ? mode.charter?.hash ?? null : null,
            charterAcceptedAt: mode.kind === "accept" ? mode.charter?.at ?? null : null,
          },
        })
        return { kind: "approval", days }
      }

      // Applied: the person's own registrations, a series for them, the holder's stopped.
      const charter = mode.kind === "accept"
        ? { hash: mode.charter?.hash ?? null, at: mode.charter?.at ?? null }
        : { hash: h.charterAcceptedHash, at: h.charterAcceptedAt }
      const firstDay = split.transfer[0].shift.date
      let personalToken = ""
      const newSeries = await tx.registrationSeries.create({
        data: {
          eventId, volunteerId: recipientId, recurrenceId: series.recurrenceId, startTime: series.startTime,
          fromDay: firstDay, untilDay: series.untilDay, status: "active", source: "public_form",
          charterAcceptedHash: charter.hash, charterAcceptedAt: charter.at,
        },
        select: { id: true },
      })
      for (const r of split.transfer) {
        const token = generateToken()
        if (!personalToken) personalToken = token
        const created = await tx.registration.create({
          data: {
            eventId, shiftId: r.shiftId, volunteerId: recipientId, source: "public_form", status: "active",
            ...registrationToken.data(token),
            charterAcceptedHash: charter.hash, charterAcceptedAt: charter.at, seriesId: newSeries.id, linkEmailedAt: null,
          },
          select: { id: true },
        })
        await tx.registrationSeriesDate.create({ data: { seriesId: newSeries.id, day: r.shift.date, outcome: "registered", registrationId: created.id, notifiedAt: now } })
      }
      await tx.registrationSeries.update({ where: { id: seriesId }, data: { status: "stopped", stoppedAt: now } })
      await tx.registrationSeriesDate.updateMany({ where: { seriesId, notifiedAt: null }, data: { notifiedAt: now } })
      await clearShiftDeclines(tx, recipientId, split.transfer.map((r) => r.shiftId))
      const holderActor: LogActor = { type: "volunteer", id: h.volunteerId }
      await endSwapsIn(tx, { registrationIds: ids }, "registration_gone", holderActor, now)
      await tx.seriesHandover.update({
        where: { id: h.id },
        data: {
          status: "applied", recipientId, appliedAt: now, newSeriesId: newSeries.id, termsHash,
          ...(mode.kind === "accept" ? { acceptedAt: now, charterAcceptedHash: charter.hash, charterAcceptedAt: charter.at } : {}),
          ...(mode.kind === "decide" ? { decidedById: mode.adminId, decidedAt: now } : {}),
        },
      })
      return { kind: "applied", days, newSeriesId: newSeries.id, recipientId, dropped: split.dropped.map((r) => r.id), personalToken }
    }, { timeout: 20_000 })
  } catch (e) {
    if (!(e instanceof Rollback)) throw e
    if (e.outcome.kind === "gone" && e.outcome.seriesStopped) {
      await prisma.seriesHandover.updateMany({ where: { id: h.id, status: { in: [...HANDOVER_LIVE_STATUSES] } }, data: { status: "impossible", endedAt: now, endReason: "series_stopped" } })
      return { kind: "gone" }
    }
    return e.outcome
  }
}

/** After an applied handover: the logs, and the holder's waitlist entries and requests withdrawn the ordinary way. */
async function afterApplied(h: Loaded, out: Extract<Outcome, { kind: "applied" }>, now: Date): Promise<void> {
  // The activity log of both members (#488): who gave, who took, how many dates; no address.
  const facts = { event: { from: null, to: h.eventId }, dates: { from: null, to: out.days.transfer.length } }
  await logOrgEvent({ organizationId: h.event.organizationId, actor: { type: "volunteer", id: out.recipientId }, action: "member.series_handover_given", entityType: "Member", entityId: h.volunteerId, changes: facts })
  await logOrgEvent({ organizationId: h.event.organizationId, actor: { type: "volunteer", id: out.recipientId }, action: "member.series_handover_received", entityType: "Member", entityId: out.recipientId, changes: facts })
  await queueHandoverOutcome({ handoverId: h.id, notice: { kind: "done", days: out.days.transfer, kept: out.days.kept, recipientToken: out.personalToken }, now })
  const created = await prisma.registration.findMany({ where: { seriesId: out.newSeriesId }, select: { id: true, shiftId: true } })
  for (const r of created) {
    await logEvent({
      eventId: h.eventId, actor: { type: "volunteer", id: out.recipientId }, action: "registration.created",
      entityType: "Registration", entityId: r.id,
      changes: { shiftId: { from: null, to: r.shiftId }, series: { from: null, to: out.newSeriesId }, handover: { from: null, to: h.id } },
    }).catch(reportError("series_handover.log"))
  }
  const timeZone = orgTimeZone(h.event.organization)
  for (const id of out.dropped) {
    const registration = await prisma.registration.findUnique({
      where: { id },
      include: {
        volunteer: { select: { firstName: true, lastName: true, email: true } },
        shift: { select: { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true } },
        event: { select: { id: true, title: true, organizationId: true, cancelDeadlineDays: true, cancelDeadlineHours: true, organization: { select: { slug: true, timeZone: true } } } },
      },
    })
    if (!registration) continue
    await withdrawRegistration({ registration, message: null, now, timeZone, confirmToVolunteer: false }).catch(reportError("series_handover.withdraw"))
  }
}

// ── The offer as the link shows it ──────────────────────────────────────────

export type HandoverOffer =
  | { kind: "gone" }
  /** Accepted; an organiser decides. Nothing more to do on this link. */
  | { kind: "waiting" }
  /** Done: the person's own page is in the email that followed; this link reveals no token. */
  | { kind: "applied" }
  | {
      kind: "offer"
      holderName: string
      eventTitle: string
      /** Which refusal texts the page says (#2049). */
      eventKind: EventKind
      organizationName: string
      roleName: string
      startTime: string
      endTime: string
      /** As loaded, without any lock or trial: the preview judges them. */
      days: HandoverDays
      /** "YYYY-MM-DD", the last day the link works (organisation's calendar). */
      expiresDay: string
      needs: HandoverNeeds
      /** The convention's text when one is asked. */
      convention: string | null
      /** The event asks an organiser to approve every handover; a date « sur validation » may too. */
      approval: boolean
    }

/**
 * What the link shows when opened (#1923, lot 5d-3). A read: no lock, no trial, nothing written,
 * so an email scanner opening the link changes nothing. The preview and the acceptance, both by
 * POST, judge for real.
 */
export async function loadHandoverOffer(input: { token: string; now: Date }): Promise<HandoverOffer> {
  const h = await prisma.seriesHandover.findUnique({
    where: { tokenHash: hashToken(input.token) },
    select: {
      ...LOADED_SELECT,
      holder: { select: { firstName: true, lastName: true } },
      event: { select: { ...EVENT_SELECT, title: true, kind: true, organization: { select: { ...EVENT_SELECT.organization.select, name: true } } } },
    },
  })
  if (!h || handoversClosed(h.event)) return { kind: "gone" }
  if (h.status === "approval") return { kind: "waiting" }
  if (h.status === "applied") return { kind: "applied" }
  if (h.status !== "open" || h.expiresAt.getTime() <= input.now.getTime()) return { kind: "gone" }
  const timeZone = orgTimeZone(h.event.organization)
  const regs = await prisma.registration.findMany({ where: { seriesId: h.seriesId, volunteerId: h.volunteerId, status: { in: [...LIVE_STATUSES] } }, select: REG_SELECT })
  const split = splitHandoverDates(regs, h.event, timeZone, input.now)
  if (split.transfer.length === 0) return { kind: "gone" }
  const known = h.recipientId
    ? await prisma.volunteer.findUnique({ where: { id: h.recipientId }, select: { id: true, phone: true, birthDate: true } })
    : await prisma.volunteer.findFirst({
        where: { organizationId: h.event.organizationId, email: { equals: h.recipientEmail, mode: "insensitive" }, erasedAt: null, mergedIntoId: null },
        select: { id: true, phone: true, birthDate: true },
      })
  const { needs } = await profileNeeds(prisma, h, known, split.transfer.map((r) => r.shift))
  const first = split.transfer[0].shift
  const org = h.event.organization
  return {
    kind: "offer",
    holderName: `${h.holder.firstName} ${h.holder.lastName}`.trim(),
    eventTitle: h.event.title,
    eventKind: eventKindOf(h.event.kind),
    organizationName: org.name,
    roleName: first.roleName,
    startTime: first.startTime,
    endTime: first.endTime,
    days: {
      transfer: split.transfer.map((r) => dayKey(r.shift.date)),
      kept: split.kept.map((r) => dayKey(r.shift.date)),
      dropped: split.dropped.map((r) => dayKey(r.shift.date)),
    },
    expiresDay: localDay(new Date(h.expiresAt.getTime() - 1), timeZone),
    needs,
    convention: needs.convention ? resolveCharterText(org.volunteerCharter, org.hasOrgInsurance) : null,
    approval: h.event.shiftSwapsApproval,
  }
}

async function loadByToken(token: string): Promise<Loaded | null> {
  return prisma.seriesHandover.findUnique({ where: { tokenHash: hashToken(token) }, select: { ...LOADED_SELECT } })
}

const LOADED_SELECT = {
  id: true, eventId: true, seriesId: true, volunteerId: true, recipientEmail: true, recipientId: true,
  status: true, expiresAt: true, termsHash: true, acceptedTerms: true, charterAcceptedHash: true, charterAcceptedAt: true,
  event: { select: EVENT_SELECT },
} as const

export type PreviewResult = Exclude<Outcome, { kind: "approval" } | { kind: "applied" } | { kind: "new_terms" }>

/** What would happen if the person accepted now, judged under lock and undone. */
export async function previewHandover(input: { token: string; profile?: HandoverProfile | null; now: Date }): Promise<PreviewResult> {
  const h = await loadByToken(input.token)
  if (!h) return { kind: "gone" }
  if (handoversClosed(h.event)) return { kind: "gone" }
  const out = await retryOnConflict(() => runHandover(h, { kind: "preview", profile: input.profile ?? null }, input.now))
  return out as PreviewResult
}

/**
 * What the page is told. Never the person's personal token: the link may have been forwarded, and
 * for an existing member that token opens their own page. It travels only in the email to the
 * address (series_handover_done).
 */
type Public<O> = O extends { kind: "applied" } ? Omit<O, "personalToken"> : O
const publicOutcome = <O extends Outcome>(out: O): Public<O> => {
  if (out.kind !== "applied") return out as Public<O>
  const { personalToken: _secret, ...rest } = out as Extract<Outcome, { kind: "applied" }>
  return rest as Public<O>
}

export type AcceptResult = Public<Exclude<Outcome, { kind: "preview" }>>

/**
 * The convention the person ticked (#569): the organisation's text as it is now, hashed and kept
 * once per text, as the sign-up does. Null when none is asked or the box was not ticked (the
 * profile check under lock then asks for it).
 */
async function conventionProof(h: Loaded, profile: HandoverProfile | null, now: Date): Promise<{ hash: string; at: Date } | null> {
  const org = h.event.organization
  if (!isVolunteerConventionAsked(org.volunteerConventionEnabled) || profile?.conventionAccepted !== true) return null
  const text = resolveCharterText(org.volunteerCharter, org.hasOrgInsurance)
  const hash = hashCharterText(text)
  try {
    await prisma.charterVersion.upsert({ where: { organizationId_hash: { organizationId: h.event.organizationId, hash } }, create: { organizationId: h.event.organizationId, hash, text }, update: {} })
  } catch (e) {
    if (!isUniqueViolation(e)) throw e
  }
  return { hash, at: now }
}

/**
 * The person accepts the terms they read (`termsHash`). Applied at once, or held for an
 * organiser when the event asks for an approval or a date is « sur validation ».
 */
export async function acceptHandover(input: {
  token: string; termsHash: string; profile?: HandoverProfile | null; now: Date
}): Promise<AcceptResult> {
  const h = await loadByToken(input.token)
  if (!h) return { kind: "gone" }
  const charter = await conventionProof(h, input.profile ?? null, input.now)
  const out = await retryOnConflict(() => runHandover(h, { kind: "accept", profile: input.profile ?? null, termsHash: input.termsHash, charter }, input.now))
  if (out.kind === "applied") await afterApplied(h, out, input.now)
  else if (out.kind === "approval") await queueHandoverOutcome({ handoverId: h.id, notice: { kind: "pending", days: out.days.transfer }, now: input.now })
  return publicOutcome(out as Exclude<Outcome, { kind: "preview" }>)
}

export type DecideResult = { kind: "not_found" } | { kind: "declined" } | Public<Exclude<Outcome, { kind: "preview" } | { kind: "needs_profile" }>>

/**
 * An organiser decides on an accepted handover. Every rule runs again: an approval never overrides
 * one. A refusal under the rules ends the proposal (`impossible`); the series stays the holder's.
 */
export async function decideHandover(input: { organizationId: string; eventId: string; handoverId: string; approve: boolean; adminId: string; now: Date }): Promise<DecideResult> {
  const h = await prisma.seriesHandover.findFirst({ where: { id: input.handoverId, eventId: input.eventId, event: { organizationId: input.organizationId } }, select: { ...LOADED_SELECT } })
  if (!h) return { kind: "not_found" }
  if (!input.approve) {
    const { count } = await prisma.seriesHandover.updateMany({
      where: { id: h.id, status: "approval" },
      data: { status: "refused", endedAt: input.now, endReason: "declined_by_organisation", decidedById: input.adminId, decidedAt: input.now },
    })
    if (count === 0) return { kind: "gone" }
    await queueHandoverOutcome({ handoverId: h.id, notice: { kind: "ended", outcome: "declined", to: ["recipient", "holder"] }, now: input.now })
    return { kind: "declined" }
  }
  const out = await retryOnConflict(() => runHandover(h, { kind: "decide", adminId: input.adminId }, input.now))
  if (out.kind === "applied") await afterApplied(h, out, input.now)
  else if (out.kind === "refused") {
    const { count } = await prisma.seriesHandover.updateMany({
      where: { id: h.id, status: "approval" },
      data: { status: "impossible", endedAt: input.now, endReason: out.reason, decidedById: input.adminId, decidedAt: input.now },
    })
    if (count > 0) await queueHandoverOutcome({ handoverId: h.id, notice: { kind: "ended", outcome: "impossible", to: ["recipient", "holder"] }, now: input.now })
  }
  return publicOutcome(out as Exclude<Outcome, { kind: "preview" } | { kind: "needs_profile" }>) as DecideResult
}

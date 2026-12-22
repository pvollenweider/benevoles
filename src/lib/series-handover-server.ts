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
import {
  HANDOVER_LIVE_STATUSES, HANDOVER_PROPOSALS_PER_DAY, handoverExpiry, handoverNeedsApproval, handoverTermsHash, splitHandoverDates,
  type HandoverRefusal,
} from "@/lib/series-handover"

type Tx = Prisma.TransactionClient

const isUniqueViolation = (e: unknown) => (e as { code?: unknown })?.code === "P2002"

const EVENT_SELECT = {
  id: true, organizationId: true, overlapsAllowed: true, shiftSwapsApproval: true, publicStatus: true,
  cancelDeadlineDays: true, cancelDeadlineHours: true,
  organization: { select: { timeZone: true, active: true, suspendedAt: true } },
} as const

/** A suspended or closed organisation, or an archived event: no handover step at all. */
const handoversClosed = (event: { publicStatus: string; organization: { active: boolean; suspendedAt: Date | null } }) =>
  !orgLinksOpen(event.organization) || event.publicStatus === "archived"

const REG_SELECT = {
  id: true, status: true, shiftId: true,
  shift: { select: { id: true, date: true, startTime: true, endTime: true, label: true, roleName: true } },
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
  return count > 0
}

/** The person declines from their link. */
export async function refuseHandover(input: { token: string; now: Date }): Promise<boolean> {
  const { count } = await prisma.seriesHandover.updateMany({
    where: { tokenHash: hashToken(input.token), status: "open", expiresAt: { gt: input.now } },
    data: { status: "refused", endedAt: input.now, endReason: "refused" },
  })
  return count > 0
}

/** Proposals nobody answered in time (the hourly job). An accepted one waiting for an organiser stays. */
export async function expireHandovers(now: Date): Promise<number> {
  const { count } = await prisma.seriesHandover.updateMany({
    where: { status: "open", expiresAt: { lte: now } },
    data: { status: "expired", endedAt: now, endReason: "expired" },
  })
  return count
}

// ── The transfer, judged under lock ────────────────────────────────────────

export type HandoverProfile = { firstName: string; lastName: string; birthDate?: Date | null }

export type HandoverDays = { transfer: string[]; kept: string[]; dropped: string[] }

type Mode =
  | { kind: "preview"; profile: HandoverProfile | null }
  | { kind: "accept"; profile: HandoverProfile | null; termsHash: string; charter: { hash: string; at: Date } | null }
  | { kind: "decide"; adminId: string }

type Outcome =
  | { kind: "gone"; seriesStopped?: boolean }
  | { kind: "needs_profile" }
  | { kind: "new_terms"; days: HandoverDays; termsHash: string }
  | { kind: "refused"; reason: HandoverRefusal; days: HandoverDays }
  | { kind: "preview"; days: HandoverDays; termsHash: string; needsApproval: boolean }
  | { kind: "approval"; days: HandoverDays }
  | { kind: "applied"; days: HandoverDays; newSeriesId: string; recipientId: string; dropped: string[] }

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
  status: string; expiresAt: Date; termsHash: string | null; charterAcceptedHash: string | null; charterAcceptedAt: Date | null
  event: { id: string; organizationId: string; overlapsAllowed: boolean; shiftSwapsApproval: boolean; publicStatus: string; cancelDeadlineDays: number | null; cancelDeadlineHours: number | null; organization: { timeZone: string | null; active: boolean; suspendedAt: Date | null } }
}

async function runHandover(h: Loaded, mode: Mode, now: Date): Promise<Outcome> {
  const { eventId, seriesId } = h
  const timeZone = orgTimeZone(h.event.organization)
  // Already over as loaded: said at once, before asking a newcomer for their name. Read again
  // under the lock below, which decides.
  if (h.status !== (mode.kind === "decide" ? "approval" : "open") || (mode.kind !== "decide" && h.expiresAt.getTime() <= now.getTime())) return { kind: "gone" }
  // The person's record found before the transaction, as the sign-up does; read again under lock.
  const known = h.recipientId
    ? { id: h.recipientId }
    : await prisma.volunteer.findFirst({
        where: { organizationId: h.event.organizationId, email: { equals: h.recipientEmail, mode: "insensitive" }, erasedAt: null, mergedIntoId: null },
        select: { id: true },
      })
  const profile = mode.kind === "decide" ? null : mode.profile
  if (!known && !profile) return { kind: "needs_profile" }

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
      const termsHash = handoverTermsHash(seriesId, days.transfer)
      if (split.transfer.length === 0) return { kind: "refused", reason: "nothing_ahead", days }
      if (mode.kind === "accept" && mode.termsHash !== termsHash) return { kind: "new_terms", days, termsHash }
      if (mode.kind === "decide" && h.termsHash !== termsHash) throw new Rollback({ kind: "refused", reason: "closed", days })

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
      try {
        ;({ volunteerId: recipientId } = await lockSignupVolunteer(tx, {
          existingId: known?.id ?? null,
          organizationId: h.event.organizationId,
          email: h.recipientEmail,
          create: { firstName: profile?.firstName ?? "", lastName: profile?.lastName ?? "", birthDate: profile?.birthDate ?? null },
        }))
      } catch (e) {
        if (e instanceof SignupMatchMovedError) return { kind: "refused", reason: "member_gone", days }
        throw e
      }
      if (recipientId === h.volunteerId) return { kind: "refused", reason: "member_gone", days }
      const [member] = await tx.$queryRaw<{ active: boolean; tags: string[]; birthDate: Date | null; mergedIntoId: string | null }[]>`
        SELECT active, tags, "birthDate", "mergedIntoId" FROM "Volunteer" WHERE id = ${recipientId}`
      if (!member || member.mergedIntoId) return { kind: "refused", reason: "member_gone", days }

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
      const newSeries = await tx.registrationSeries.create({
        data: {
          eventId, volunteerId: recipientId, recurrenceId: series.recurrenceId, startTime: series.startTime,
          fromDay: firstDay, untilDay: series.untilDay, status: "active", source: "public_form",
          charterAcceptedHash: charter.hash, charterAcceptedAt: charter.at,
        },
        select: { id: true },
      })
      for (const r of split.transfer) {
        const created = await tx.registration.create({
          data: {
            eventId, shiftId: r.shiftId, volunteerId: recipientId, source: "public_form", status: "active",
            ...registrationToken.data(generateToken()),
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
      return { kind: "applied", days, newSeriesId: newSeries.id, recipientId, dropped: split.dropped.map((r) => r.id) }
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

async function loadByToken(token: string): Promise<Loaded | null> {
  return prisma.seriesHandover.findUnique({ where: { tokenHash: hashToken(token) }, select: { ...LOADED_SELECT } })
}

const LOADED_SELECT = {
  id: true, eventId: true, seriesId: true, volunteerId: true, recipientEmail: true, recipientId: true,
  status: true, expiresAt: true, termsHash: true, charterAcceptedHash: true, charterAcceptedAt: true,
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

export type AcceptResult = Exclude<Outcome, { kind: "preview" }>

/**
 * The person accepts the terms they read (`termsHash`). Applied at once, or held for an
 * organiser when the event asks for an approval or a date is « sur validation ».
 */
export async function acceptHandover(input: {
  token: string; termsHash: string; profile?: HandoverProfile | null; charter: { hash: string; at: Date } | null; now: Date
}): Promise<AcceptResult> {
  const h = await loadByToken(input.token)
  if (!h) return { kind: "gone" }
  const out = await retryOnConflict(() => runHandover(h, { kind: "accept", profile: input.profile ?? null, termsHash: input.termsHash, charter: input.charter }, input.now))
  if (out.kind === "applied") await afterApplied(h, out, input.now)
  return out as AcceptResult
}

export type DecideResult = { kind: "not_found" } | { kind: "declined" } | Exclude<Outcome, { kind: "preview" } | { kind: "needs_profile" }>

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
    return count > 0 ? { kind: "declined" } : { kind: "gone" }
  }
  const out = await retryOnConflict(() => runHandover(h, { kind: "decide", adminId: input.adminId }, input.now))
  if (out.kind === "applied") await afterApplied(h, out, input.now)
  else if (out.kind === "refused") {
    await prisma.seriesHandover.updateMany({
      where: { id: h.id, status: "approval" },
      data: { status: "impossible", endedAt: input.now, endReason: out.reason, decidedById: input.adminId, decidedAt: input.now },
    })
  }
  return out as DecideResult
}

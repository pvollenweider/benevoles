// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "@/lib/prisma"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import type { Prisma } from "@/generated/prisma/client"
import { planVolunteerWithdraw } from "@/lib/volunteer-withdraw"
import { withdrawRegistration } from "@/lib/volunteer-withdraw-server"
import { selfCancelState } from "@/lib/cancel-deadline"
import { enqueueNotifications, deliverAfterResponse } from "@/lib/notifications/outbox"
import { ensureOrgLinkForEmail, type OrgLinkEmailDb } from "@/lib/org-link"
import { reportError } from "@/lib/report-error"
import type { AbsenceEmailDate } from "@/lib/notifications/templates/absence"
export { currentAbsences } from "@/lib/volunteer-absence-db"
import {
  absenceDayDate, absenceDayKey, absencesOverlap, checkAbsenceRange, todayInZone,
  type AbsenceRange, type AbsenceRangeError, type AbsenceView,
} from "@/lib/volunteer-absence"

/**
 * Long absences (#1923), server side. An absence covers the whole organisation: declaring it
 * cancels the person's live registrations on its days, of every event, each through the usual
 * self-cancellation (deadlines, waitlist promotion, the organisers told, the person's own grouped
 * confirmation). Series production (registration-series-server.ts) skips its days from then on.
 * A sign-up the person or an organiser makes on purpose on such a day stays possible, and so does
 * a waitlist offer: they decide.
 *
 * An organiser may record or change the absence for the person (lot 5c): the same rules on their
 * behalf, logged as theirs, and one email to the person in place of the per-event confirmations.
 * Every write, by either, is a fact of the member's chronology (OrgLog, dates only, no reason).
 *
 * Every write locks the member row first, as series production does: an absence committed is seen
 * by any later pass, and a date produced before it is found by the cancellation that follows the
 * commit.
 */

export type { AbsenceView }

export type AbsenceOwner = { volunteerId: string; organizationId: string }

export type KeptDate = { registrationId: string; day: string; eventTitle: string }

/** A registration of the period, for the organiser's preview and for the email. */
export type AbsenceDateLine = AbsenceEmailDate & { registrationId: string; status: string }

export type AbsenceWriteResult =
  | { kind: "invalid"; error: AbsenceRangeError | "overlap" }
  | { kind: "not_found" }
  | {
    kind: "saved"; absence: AbsenceView; cancelled: number; cancelledIds: string[]; kept: KeptDate[]
    /** The detail of both, for the organiser's result (lot 5c). */
    cancelledLines: AbsenceDateLine[]; keptLines: AbsenceDateLine[]
    /** Recorded by an organiser: whether the email to the person was queued (none without an address). */
    emailQueued: boolean
  }

const VIEW_SELECT = { id: true, fromDay: true, untilDay: true, createdByType: true } as const

function view(row: { id: string; fromDay: Date; untilDay: Date; createdByType: string }): AbsenceView {
  return { id: row.id, fromDay: absenceDayKey(row.fromDay), untilDay: absenceDayKey(row.untilDay), createdByType: row.createdByType }
}

export type AbsenceActor = { type: "volunteer" } | { type: "admin"; id: string }
type Actor = AbsenceActor

/**
 * The chronology fact of a write (OrgLog, in the write's own transaction), without its action: each
 * call site writes its action as a literal, so the log labels stay checked (#704).
 */
function absenceLogRow(owner: AbsenceOwner, actor: Actor, before: AbsenceRange | null, after: AbsenceRange | null) {
  return {
    organizationId: owner.organizationId,
    actorType: actor.type,
    actorId: actor.type === "admin" ? actor.id : owner.volunteerId,
    entityType: "Member",
    entityId: owner.volunteerId,
    changes: {
      fromDay: { from: before?.fromDay ?? null, to: after?.fromDay ?? null },
      untilDay: { from: before?.untilDay ?? null, to: after?.untilDay ?? null },
    },
  } satisfies Omit<Prisma.OrgLogUncheckedCreateInput, "action">
}

/**
 * Declares an absence, or changes one (`absenceId`). A started absence keeps its first day: only
 * its end moves. Overlapping another absence of the person is refused. Then cancels the live
 * registrations on its days; dates past their cancellation deadline stay and are returned.
 */
export async function saveAbsence(input: {
  owner: AbsenceOwner
  raw: { fromDay?: unknown; untilDay?: unknown }
  absenceId?: string
  actor: Actor
  timeZone: string
  now: Date
}): Promise<AbsenceWriteResult> {
  const { owner, actor, timeZone, now } = input
  const today = todayInZone(now, timeZone)

  const written = await prisma.$transaction(async (tx) => {
    const [member] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Volunteer"
      WHERE id = ${owner.volunteerId} AND "organizationId" = ${owner.organizationId} AND "erasedAt" IS NULL AND "mergedIntoId" IS NULL
      FOR UPDATE`
    if (!member) return { kind: "not_found" } as const
    const existing = input.absenceId
      ? await tx.volunteerAbsence.findFirst({ where: { id: input.absenceId, ...owner }, select: VIEW_SELECT })
      : null
    if (input.absenceId && !existing) return { kind: "not_found" } as const
    // An absence already started keeps its first day, even though it is now in the past.
    const started = existing && absenceDayKey(existing.fromDay) < today
    const checked = checkAbsenceRange(
      started ? { fromDay: today, untilDay: input.raw.untilDay } : input.raw,
      today,
    )
    if (typeof checked === "string") return { kind: "invalid", error: checked } as const
    const range = started ? { fromDay: absenceDayKey(existing.fromDay), untilDay: checked.untilDay } : checked
    if (existing && absenceDayKey(existing.untilDay) < today) return { kind: "not_found" } as const

    const others = await tx.volunteerAbsence.findMany({
      where: { ...owner, untilDay: { gte: absenceDayDate(today) }, ...(existing ? { id: { not: existing.id } } : {}) },
      select: { fromDay: true, untilDay: true },
    })
    if (others.some((o) => absencesOverlap(range, { fromDay: absenceDayKey(o.fromDay), untilDay: absenceDayKey(o.untilDay) }))) {
      return { kind: "invalid", error: "overlap" } as const
    }
    const data = { fromDay: absenceDayDate(range.fromDay), untilDay: absenceDayDate(range.untilDay) }
    const row = existing
      ? await tx.volunteerAbsence.update({ where: { id: existing.id }, data, select: VIEW_SELECT })
      : await tx.volunteerAbsence.create({
        data: { ...owner, ...data, createdByType: actor.type, createdById: actor.type === "admin" ? actor.id : null },
        select: VIEW_SELECT,
      })
    const before = existing ? { fromDay: absenceDayKey(existing.fromDay), untilDay: absenceDayKey(existing.untilDay) } : null
    await tx.orgLog.create({ data: { ...absenceLogRow(owner, actor, before, range), action: existing ? "member.absence_changed" : "member.absence_recorded" } })
    return { kind: "saved", absence: view(row), changed: !!existing } as const
  })
  if (written.kind !== "saved") return written

  const done = await cancelDuring(owner, written.absence, actor, timeZone, now)
  const emailQueued = actor.type === "admin" ? await tellRecorded(owner, written.absence, written.changed, done, now) : false
  return {
    kind: "saved", absence: written.absence, cancelled: done.cancelledIds.length, cancelledIds: done.cancelledIds, kept: done.kept,
    cancelledLines: done.cancelledLines, keptLines: done.keptLines, emailQueued,
  }
}

/**
 * The organiser recorded the absence: one email to the person (#1923, lot 5c), the dates that went
 * and those that stay, in place of the per-event withdrawal confirmations. Best-effort: the
 * absence and its cancellations are done whatever happens here.
 */
async function tellRecorded(owner: AbsenceOwner, range: AbsenceRange, changed: boolean, done: Cancelled, now: Date): Promise<boolean> {
  try {
    const member = await prisma.volunteer.findFirst({
      where: { id: owner.volunteerId, organizationId: owner.organizationId },
      select: { firstName: true, lastName: true, email: true, organization: { select: { name: true, slug: true } } },
    })
    if (!member?.email || !member.organization) return false
    const link = await ensureOrgLinkForEmail(prisma as unknown as OrgLinkEmailDb, owner.volunteerId, owner.organizationId, now, member.organization.name)
    const strip = ({ day, eventTitle, roleName, startTime, endTime }: AbsenceDateLine): AbsenceEmailDate => ({ day, eventTitle, roleName, startTime, endTime })
    const ids = await enqueueNotifications([{
      kind: "absence_recorded",
      recipient: { email: member.email, name: `${member.firstName} ${member.lastName}` },
      dedupeKey: `absence_recorded:${owner.volunteerId}:${range.fromDay}:${range.untilDay}:${now.getTime()}`,
      organizationId: owner.organizationId,
      volunteerId: owner.volunteerId,
      data: {
        volunteerName: `${member.firstName} ${member.lastName}`,
        organizationName: member.organization.name,
        fromDay: range.fromDay,
        untilDay: range.untilDay,
        changed,
        cancelled: done.cancelledLines.map(strip),
        kept: done.keptLines.map(strip),
        orgSlug: member.organization.slug,
        orgToken: link?.token ?? null,
      },
    }], prisma, { organizationId: owner.organizationId })
    // Queued is what the organiser is told; the delivery itself is the outbox's, retried there.
    try { deliverAfterResponse(ids) } catch (e) { reportError("absence.recorded_email.deliver")(e) }
    return ids.length > 0
  } catch (e) {
    reportError("absence.recorded_email")(e)
    return false
  }
}

type Cancelled = { cancelledIds: string[]; kept: KeptDate[]; cancelledLines: AbsenceDateLine[]; keptLines: AbsenceDateLine[] }

const lineOf = (r: { id: string; status: string; shift: { date: Date; roleName: string; startTime: string; endTime: string }; event: { title: string } }): AbsenceDateLine => ({
  registrationId: r.id, status: r.status, day: absenceDayKey(r.shift.date), eventTitle: r.event.title,
  roleName: r.shift.roleName, startTime: r.shift.startTime, endTime: r.shift.endTime,
})

/**
 * What declaring `raw` would do, without writing (the organiser's preview, lot 5c): the live
 * registrations of the period not started yet, split by the same deadline rule as the
 * cancellation itself. The volunteer's page computes the same split from its own cards.
 */
export async function previewAbsence(input: {
  owner: AbsenceOwner
  raw: { fromDay?: unknown; untilDay?: unknown }
  absenceId?: string
  timeZone: string
  now: Date
}): Promise<{ kind: "invalid"; error: AbsenceRangeError | "overlap" } | { kind: "not_found" } | { kind: "preview"; range: AbsenceRange; cancel: AbsenceDateLine[]; keep: AbsenceDateLine[] }> {
  const { owner, timeZone, now } = input
  const today = todayInZone(now, timeZone)
  const member = await prisma.volunteer.findFirst({ where: { id: owner.volunteerId, organizationId: owner.organizationId, erasedAt: null, mergedIntoId: null }, select: { id: true } })
  if (!member) return { kind: "not_found" }
  const existing = input.absenceId
    ? await prisma.volunteerAbsence.findFirst({ where: { id: input.absenceId, ...owner, untilDay: { gte: absenceDayDate(today) } }, select: VIEW_SELECT })
    : null
  if (input.absenceId && !existing) return { kind: "not_found" }
  const started = existing && absenceDayKey(existing.fromDay) < today
  const checked = checkAbsenceRange(started ? { fromDay: today, untilDay: input.raw.untilDay } : input.raw, today)
  if (typeof checked === "string") return { kind: "invalid", error: checked }
  const range = started ? { fromDay: absenceDayKey(existing.fromDay), untilDay: checked.untilDay } : checked
  const others = await prisma.volunteerAbsence.findMany({
    where: { ...owner, untilDay: { gte: absenceDayDate(today) }, ...(existing ? { id: { not: existing.id } } : {}) },
    select: { fromDay: true, untilDay: true },
  })
  if (others.some((o) => absencesOverlap(range, { fromDay: absenceDayKey(o.fromDay), untilDay: absenceDayKey(o.untilDay) }))) {
    return { kind: "invalid", error: "overlap" }
  }
  const regs = await prisma.registration.findMany({
    where: {
      volunteerId: owner.volunteerId,
      status: { in: [...LIVE_STATUSES] },
      event: { organizationId: owner.organizationId },
      shift: { date: { gte: absenceDayDate(range.fromDay), lte: absenceDayDate(range.untilDay) } },
    },
    select: {
      id: true, status: true,
      shift: { select: { date: true, roleName: true, startTime: true, endTime: true } },
      event: { select: { title: true, cancelDeadlineDays: true, cancelDeadlineHours: true } },
    },
    orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }],
  })
  const cancel: AbsenceDateLine[] = []
  const keep: AbsenceDateLine[] = []
  for (const r of regs) {
    if (shiftStartsAt(r.shift, timeZone).getTime() <= now.getTime()) continue
    if (!planVolunteerWithdraw(r.status)) continue
    const state = selfCancelState({ status: r.status, shift: r.shift, setting: r.event, timeZone, now })
    ;(state.allowed ? cancel : keep).push(lineOf(r))
  }
  return { kind: "preview", range, cancel, keep }
}

/** Rounds of cancellation: a second one catches a place that changed status under the first. */
const CANCEL_ROUNDS = 3

/**
 * Cancels the person's live registrations on the absence's days, of every event of the
 * organisation, as if they had withdrawn each one. Read after the absence committed: a date a
 * concurrent pass produced before the commit is in this list, none can be produced after it. A
 * waiting entry offered a place between the read and its cancellation is found « settled » by the
 * conditional update: the next round reads it again, as an offer, and cancels it.
 */
async function cancelDuring(owner: AbsenceOwner, range: AbsenceRange, actor: Actor, timeZone: string, now: Date): Promise<Cancelled> {
  const cancelledIds: string[] = []
  const cancelledLines: AbsenceDateLine[] = []
  const kept = new Map<string, KeptDate>()
  const keptLines = new Map<string, AbsenceDateLine>()
  // Started dates and dates past their deadline: not read again by the next round.
  const done = new Set<string>()
  for (let round = 0; round < CANCEL_ROUNDS; round++) {
    const regs = await prisma.registration.findMany({
      where: {
        volunteerId: owner.volunteerId,
        status: { in: [...LIVE_STATUSES] },
        event: { organizationId: owner.organizationId },
        shift: { date: { gte: absenceDayDate(range.fromDay), lte: absenceDayDate(range.untilDay) } },
        ...(done.size > 0 ? { id: { notIn: [...done] } } : {}),
      },
      include: {
        volunteer: { select: { firstName: true, lastName: true, email: true } },
        shift: { select: { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true } },
        event: { select: { id: true, title: true, organizationId: true, kind: true, cancelDeadlineDays: true, cancelDeadlineHours: true, organization: { select: { slug: true, timeZone: true } } } },
      },
      orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }],
    })
    let settledElsewhere = false
    for (const registration of regs) {
      // Already started or over: part of the history, not a date to cancel.
      if (shiftStartsAt(registration.shift, timeZone).getTime() <= now.getTime()) {
        done.add(registration.id)
        continue
      }
      if (!planVolunteerWithdraw(registration.status)) continue
      const out = await withdrawRegistration({
        registration, message: null, now, timeZone,
        // An organiser acts on the person's behalf: logged as theirs, the person told by one email.
        ...(actor.type === "admin" ? { actor, confirmToVolunteer: false } : {}),
      })
      if (out.kind === "withdrawn") {
        cancelledIds.push(registration.id)
        cancelledLines.push(lineOf(registration))
      } else if (out.kind === "refused") {
        done.add(registration.id)
        kept.set(registration.id, { registrationId: registration.id, day: absenceDayKey(registration.shift.date), eventTitle: registration.event.title })
        keptLines.set(registration.id, lineOf(registration))
      }
      else settledElsewhere = true
    }
    if (!settledElsewhere) break
  }
  return { cancelledIds, kept: [...kept.values()], cancelledLines, keptLines: [...keptLines.values()] }
}

/**
 * Ends an absence. One not started yet is deleted; a started one ends yesterday (its past days
 * stay true). Dates cancelled when it was declared do not come back: their places may be someone
 * else's now. Series dates never produced during it are produced again by the next pass.
 */
export async function endAbsence(owner: AbsenceOwner, absenceId: string, timeZone: string, now: Date, actor?: Actor): Promise<boolean> {
  const by: Actor = actor ?? { type: "volunteer" }
  const today = todayInZone(now, timeZone)
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Volunteer" WHERE id = ${owner.volunteerId} FOR UPDATE`
    const row = await tx.volunteerAbsence.findFirst({ where: { id: absenceId, ...owner }, select: VIEW_SELECT })
    if (!row || absenceDayKey(row.untilDay) < today) return false
    const before = { fromDay: absenceDayKey(row.fromDay), untilDay: absenceDayKey(row.untilDay) }
    if (before.fromDay >= today) {
      await tx.volunteerAbsence.delete({ where: { id: row.id } })
      await tx.orgLog.create({ data: { ...absenceLogRow(owner, by, before, null), action: "member.absence_deleted" } })
    } else {
      const yesterday = new Date(absenceDayDate(today).getTime() - 86_400_000)
      await tx.volunteerAbsence.update({ where: { id: row.id }, data: { untilDay: yesterday } })
      await tx.orgLog.create({ data: { ...absenceLogRow(owner, by, before, { fromDay: before.fromDay, untilDay: absenceDayKey(yesterday) }), action: "member.absence_ended" } })
    }
    return true
  })
}

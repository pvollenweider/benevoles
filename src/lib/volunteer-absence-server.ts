// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "@/lib/prisma"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { planVolunteerWithdraw } from "@/lib/volunteer-withdraw"
import { withdrawRegistration } from "@/lib/volunteer-withdraw-server"
import {
  absenceDayDate, absenceDayKey, absencesOverlap, checkAbsenceRange, todayInZone,
  type AbsenceRange, type AbsenceRangeError,
} from "@/lib/volunteer-absence"

/**
 * Long absences (#1923), server side. An absence covers the whole organisation: declaring it
 * cancels the person's live registrations on its days, of every event, each through the usual
 * self-cancellation (deadlines, waitlist promotion, the organisers told, the person's own grouped
 * confirmation). The automatic paths skip its days from then on: series production
 * (registration-series-server.ts) and waitlist offers (waitlist.ts). A sign-up the person or an
 * organiser makes on purpose on such a day stays possible: they decide.
 *
 * Every write locks the member row first, as series production and waitlist offers do: an absence
 * committed is seen by any later pass, and a date produced or offered before it is found by the
 * cancellation that follows the commit.
 */

export type AbsenceOwner = { volunteerId: string; organizationId: string }

export type AbsenceView = AbsenceRange & { id: string; createdByType: string }

export type KeptDate = { day: string; eventTitle: string }

export type AbsenceWriteResult =
  | { kind: "invalid"; error: AbsenceRangeError | "overlap" }
  | { kind: "not_found" }
  | { kind: "saved"; absence: AbsenceView; cancelled: number; kept: KeptDate[] }

const VIEW_SELECT = { id: true, fromDay: true, untilDay: true, createdByType: true } as const

function view(row: { id: string; fromDay: Date; untilDay: Date; createdByType: string }): AbsenceView {
  return { id: row.id, fromDay: absenceDayKey(row.fromDay), untilDay: absenceDayKey(row.untilDay), createdByType: row.createdByType }
}

/** The person's absences not over yet, soonest first. */
export async function currentAbsences(owner: AbsenceOwner, timeZone: string, now: Date): Promise<AbsenceView[]> {
  const rows = await prisma.volunteerAbsence.findMany({
    where: { ...owner, untilDay: { gte: absenceDayDate(todayInZone(now, timeZone)) } },
    select: VIEW_SELECT,
    orderBy: { fromDay: "asc" },
  })
  return rows.map(view)
}

type Actor = { type: "volunteer" } | { type: "admin"; id: string }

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
    return { kind: "saved", absence: view(row) } as const
  })
  if (written.kind !== "saved") return written

  const { cancelled, kept } = await cancelDuring(owner, written.absence, timeZone, now)
  return { ...written, cancelled, kept }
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
async function cancelDuring(owner: AbsenceOwner, range: AbsenceRange, timeZone: string, now: Date): Promise<{ cancelled: number; kept: KeptDate[] }> {
  let cancelled = 0
  const kept = new Map<string, KeptDate>()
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
        event: { select: { id: true, title: true, organizationId: true, cancelDeadlineDays: true, cancelDeadlineHours: true, organization: { select: { slug: true, timeZone: true } } } },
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
      const out = await withdrawRegistration({ registration, message: null, now, timeZone })
      if (out.kind === "withdrawn") cancelled++
      else if (out.kind === "refused") {
        done.add(registration.id)
        kept.set(registration.id, { day: absenceDayKey(registration.shift.date), eventTitle: registration.event.title })
      }
      else settledElsewhere = true
    }
    if (!settledElsewhere) break
  }
  return { cancelled, kept: [...kept.values()] }
}

/**
 * Ends an absence. One not started yet is deleted; a started one ends yesterday (its past days
 * stay true). Dates cancelled when it was declared do not come back: their places may be someone
 * else's now. Series dates never produced during it are produced again by the next pass.
 */
export async function endAbsence(owner: AbsenceOwner, absenceId: string, timeZone: string, now: Date): Promise<boolean> {
  const today = todayInZone(now, timeZone)
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Volunteer" WHERE id = ${owner.volunteerId} FOR UPDATE`
    const row = await tx.volunteerAbsence.findFirst({ where: { id: absenceId, ...owner }, select: VIEW_SELECT })
    if (!row || absenceDayKey(row.untilDay) < today) return false
    if (absenceDayKey(row.fromDay) >= today) {
      await tx.volunteerAbsence.delete({ where: { id: row.id } })
    } else {
      const yesterday = new Date(absenceDayDate(today).getTime() - 86_400_000)
      await tx.volunteerAbsence.update({ where: { id: row.id }, data: { untilDay: yesterday } })
    }
    return true
  })
}

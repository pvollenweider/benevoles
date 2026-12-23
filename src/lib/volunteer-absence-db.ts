// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "@/lib/prisma"
import { absenceDayDate, absenceDayKey, todayInZone, type AbsenceRange, type AbsenceView } from "@/lib/volunteer-absence"

/**
 * The ranges of declared absences (#1923) the automatic paths skip for one person, from `fromDay`
 * on: series production and waitlist offers. Kept apart from volunteer-absence-server.ts, which
 * cancels through the withdrawal path and so imports the waitlist: no import cycle. Server only.
 */
export async function absenceRanges(db: Pick<typeof prisma, "volunteerAbsence">, volunteerId: string, fromDay: Date): Promise<AbsenceRange[]> {
  const rows = await db.volunteerAbsence.findMany({ where: { volunteerId, untilDay: { gte: fromDay } }, select: { fromDay: true, untilDay: true } })
  return rows.map((r) => ({ fromDay: absenceDayKey(r.fromDay), untilDay: absenceDayKey(r.untilDay) }))
}

/** The person's absences not over yet, soonest first (the personal page). */
export async function currentAbsences(owner: { volunteerId: string; organizationId: string }, timeZone: string, now: Date): Promise<AbsenceView[]> {
  const rows = await prisma.volunteerAbsence.findMany({
    where: { ...owner, untilDay: { gte: absenceDayDate(todayInZone(now, timeZone)) } },
    select: { id: true, fromDay: true, untilDay: true, createdByType: true },
    orderBy: { fromDay: "asc" },
  })
  return rows.map((r) => ({ id: r.id, fromDay: absenceDayKey(r.fromDay), untilDay: absenceDayKey(r.untilDay), createdByType: r.createdByType }))
}

/**
 * Who among these people declared an absence covering this calendar day (a Shift.date), with the
 * range: the paths that place someone on a shift skip them (#1923). An organiser may force a
 * manual placement; nothing automatic does.
 */
export async function absentOn(db: Pick<typeof prisma, "volunteerAbsence">, volunteerIds: readonly string[], day: Date): Promise<Map<string, AbsenceRange>> {
  if (volunteerIds.length === 0) return new Map()
  const rows = await db.volunteerAbsence.findMany({
    where: { volunteerId: { in: [...volunteerIds] }, fromDay: { lte: day }, untilDay: { gte: day } },
    select: { volunteerId: true, fromDay: true, untilDay: true },
  })
  return new Map(rows.map((r) => [r.volunteerId, { fromDay: absenceDayKey(r.fromDay), untilDay: absenceDayKey(r.untilDay) }]))
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { prisma } from "@/lib/prisma"
import { absenceDayKey, type AbsenceRange } from "@/lib/volunteer-absence"

/**
 * The ranges of declared absences (#1923) the automatic paths skip for one person, from `fromDay`
 * on: series production and waitlist offers. Kept apart from volunteer-absence-server.ts, which
 * cancels through the withdrawal path and so imports the waitlist: no import cycle. Server only.
 */
export async function absenceRanges(db: Pick<typeof prisma, "volunteerAbsence">, volunteerId: string, fromDay: Date): Promise<AbsenceRange[]> {
  const rows = await db.volunteerAbsence.findMany({ where: { volunteerId, untilDay: { gte: fromDay } }, select: { fromDay: true, untilDay: true } })
  return rows.map((r) => ({ fromDay: absenceDayKey(r.fromDay), untilDay: absenceDayKey(r.untilDay) }))
}

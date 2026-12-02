// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "@/lib/prisma"
import { PUBLIC_FIGURE_METRICS, publicFigures, type PublicFigure } from "@/lib/public-figures"

/**
 * The queries behind /chiffres. Server only (it imports Prisma). Four platform counters and three
 * counts, nothing per organisation: the rows are totals, see src/lib/public-figures.ts.
 *
 * « People registered »: the volunteer records that have at least one registration. A volunteer
 * record belongs to one association, so a person registered with two associations counts twice; an
 * erased member's record stays (emptied) with its registrations, so erasing does not lower it.
 */
export async function loadPublicFigures(): Promise<PublicFigure[]> {
  const [counters, organizationsActive, eventsPublished, peopleRegistered] = await Promise.all([
    prisma.platformCounter.findMany({ where: { metric: { in: [...PUBLIC_FIGURE_METRICS] } } }),
    prisma.organization.count({ where: { active: true } }),
    prisma.event.count({ where: { publicStatus: "published" } }),
    prisma.volunteer.count({ where: { registrations: { some: {} } } }),
  ])
  return publicFigures(counters, { organizationsActive, eventsPublished, peopleRegistered })
}

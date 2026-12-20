// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { OCCUPYING_STATUSES } from "./registration-capacity"

/** The slice of a transaction the counts need. */
export type PlacementCountsDb = {
  registration: {
    groupBy(args: {
      by: ["shiftId"]
      where: Record<string, unknown>
      _count?: { _all: true }
      _max?: { waitingPosition: true }
    }): Promise<{ shiftId: string; _count?: { _all: number }; _max?: { waitingPosition: number | null } }[]>
  }
}

/**
 * The places taken and the last waiting position of every picked shift, in two queries for the
 * whole selection (#1838) instead of two per shift: the public sign-up holds the shifts' locks
 * while they run. `notPending` leaves out the provisional places of this very request's earlier
 * pending confirmation, as the per-shift count did.
 */
export async function placementCounts(
  db: PlacementCountsDb,
  shiftIds: string[],
  notPending: Record<string, unknown>,
): Promise<{ occupiedByShift: Map<string, number>; maxWaitingByShift: Map<string, number | null> }> {
  const occupiedByShift = new Map<string, number>()
  const maxWaitingByShift = new Map<string, number | null>()
  if (shiftIds.length === 0) return { occupiedByShift, maxWaitingByShift }
  const occupied = await db.registration.groupBy({
    by: ["shiftId"],
    where: { shiftId: { in: shiftIds }, status: { in: [...OCCUPYING_STATUSES] }, ...notPending },
    _count: { _all: true },
  })
  for (const row of occupied) occupiedByShift.set(row.shiftId, row._count?._all ?? 0)
  const waiting = await db.registration.groupBy({
    by: ["shiftId"],
    where: { shiftId: { in: shiftIds }, status: { in: ["waiting", "offered"] } },
    _max: { waitingPosition: true },
  })
  for (const row of waiting) maxWaitingByShift.set(row.shiftId, row._max?.waitingPosition ?? null)
  return { occupiedByShift, maxWaitingByShift }
}

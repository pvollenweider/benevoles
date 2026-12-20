// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"
import { placementCounts, type PlacementCountsDb } from "../signup-placement-counts"
import { OCCUPYING_STATUSES } from "../registration-capacity"

// The public sign-up counts places for the whole selection in two queries (#1838).
describe("placementCounts", () => {
  it("asks two grouped queries for any number of shifts, and maps them back per shift", async () => {
    const groupBy = vi.fn(async (args: { _count?: unknown }) =>
      args._count
        ? [{ shiftId: "s1", _count: { _all: 3 } }]
        : [{ shiftId: "s2", _max: { waitingPosition: 4 } }, { shiftId: "s3", _max: { waitingPosition: null } }])
    const ids = Array.from({ length: 300 }, (_, i) => `s${i}`)
    const notPending = { id: { notIn: ["pending-1"] } }
    const { occupiedByShift, maxWaitingByShift } = await placementCounts({ registration: { groupBy } } as unknown as PlacementCountsDb, ids, notPending)

    expect(groupBy).toHaveBeenCalledTimes(2)
    // The places taken leave out this request's own pending places; the waiting list does not.
    expect(groupBy.mock.calls[0][0]).toEqual({ by: ["shiftId"], where: { shiftId: { in: ids }, status: { in: [...OCCUPYING_STATUSES] }, id: { notIn: ["pending-1"] } }, _count: { _all: true } })
    expect(groupBy.mock.calls[1][0]).toEqual({ by: ["shiftId"], where: { shiftId: { in: ids }, status: { in: ["waiting", "offered"] } }, _max: { waitingPosition: true } })
    expect(occupiedByShift.get("s1")).toBe(3)
    expect(occupiedByShift.get("s2")).toBeUndefined()
    expect(maxWaitingByShift.get("s2")).toBe(4)
    expect(maxWaitingByShift.get("s3")).toBeNull()
  })

  it("queries nothing for an empty selection", async () => {
    const groupBy = vi.fn()
    const out = await placementCounts({ registration: { groupBy } } as unknown as PlacementCountsDb, [], {})
    expect(groupBy).not.toHaveBeenCalled()
    expect(out.occupiedByShift.size).toBe(0)
  })
})

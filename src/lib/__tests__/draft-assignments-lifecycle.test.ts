// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"
import { mergeDraftAssignments } from "../draft-assignments-lifecycle"
import { MERGE_STAMP } from "../draft-assignments"
import type { Tx } from "../registration-capacity"

type Draft = { id: string; shiftId: string; status: string }

/** A fake transaction: the absorbed member's drafts, then the kept member's pending drafts. */
function fakeTx(absorbed: Draft[], keptPendingShiftIds: string[]) {
  const findMany = vi
    .fn()
    .mockResolvedValueOnce(absorbed)
    .mockResolvedValueOnce(keptPendingShiftIds.map((shiftId) => ({ shiftId })))
  const update = vi.fn().mockResolvedValue({})
  const tx = { draftAssignment: { findMany, update } } as unknown as Tx
  return { tx, findMany, update }
}

function updateFor(update: ReturnType<typeof vi.fn>, id: string) {
  return update.mock.calls.map((c) => c[0]).find((arg) => arg.where.id === id)?.data
}

describe("mergeDraftAssignments", () => {
  it("does nothing when the absorbed member has no drafts", async () => {
    const { tx, findMany, update } = fakeTx([], [])
    expect(await mergeDraftAssignments(tx, "keep", "absorb")).toEqual({ moved: 0, discarded: 0 })
    expect(findMany).toHaveBeenCalledTimes(1)
    expect(update).not.toHaveBeenCalled()
  })

  it("reads the absorbed drafts in id order and the kept member's pending drafts", async () => {
    const { tx, findMany } = fakeTx([{ id: "d1", shiftId: "s1", status: "draft" }], [])
    await mergeDraftAssignments(tx, "keep", "absorb")
    expect(findMany).toHaveBeenNthCalledWith(1, {
      where: { volunteerId: "absorb" },
      select: { id: true, shiftId: true, status: true },
      orderBy: { id: "asc" },
    })
    expect(findMany).toHaveBeenNthCalledWith(2, { where: { volunteerId: "keep", status: "draft" }, select: { shiftId: true } })
  })

  it("moves a pending draft to the kept member and marks it to review again", async () => {
    const { tx, update } = fakeTx([{ id: "d1", shiftId: "s1", status: "draft" }], [])
    expect(await mergeDraftAssignments(tx, "keep", "absorb")).toEqual({ moved: 1, discarded: 0 })
    expect(update).toHaveBeenCalledWith({
      where: { id: "d1" },
      data: {
        volunteerId: "keep",
        availabilityStamp: MERGE_STAMP,
        ackKey: null,
        acknowledgedAt: null,
        acknowledgedById: null,
        revision: { increment: 1 },
      },
    })
  })

  it("discards a pending draft on a shift the kept member already has a pending draft on", async () => {
    const { tx, update } = fakeTx([{ id: "d1", shiftId: "s1", status: "draft" }], ["s1"])
    expect(await mergeDraftAssignments(tx, "keep", "absorb")).toEqual({ moved: 1, discarded: 1 })
    const data = updateFor(update, "d1")
    expect(data).toMatchObject({ volunteerId: "keep", availabilityStamp: MERGE_STAMP, status: "discarded" })
    expect(data.discardedAt).toBeInstanceOf(Date)
  })

  it.each(["published", "discarded"])("moves a %s draft as it is", async (status) => {
    const { tx, update } = fakeTx([{ id: "d1", shiftId: "s1", status }], ["s1"])
    expect(await mergeDraftAssignments(tx, "keep", "absorb")).toEqual({ moved: 1, discarded: 0 })
    expect(update).toHaveBeenCalledWith({ where: { id: "d1" }, data: { volunteerId: "keep" } })
  })

  it("keeps the first of two absorbed pending drafts on one shift and discards the second", async () => {
    const { tx, update } = fakeTx(
      [
        { id: "d1", shiftId: "s1", status: "draft" },
        { id: "d2", shiftId: "s1", status: "draft" },
      ],
      [],
    )
    expect(await mergeDraftAssignments(tx, "keep", "absorb")).toEqual({ moved: 2, discarded: 1 })
    expect(updateFor(update, "d1")?.status).toBeUndefined()
    expect(updateFor(update, "d2")?.status).toBe("discarded")
  })

  it("counts every absorbed draft as moved, discarded ones included", async () => {
    const { tx, update } = fakeTx(
      [
        { id: "d1", shiftId: "s1", status: "draft" },
        { id: "d2", shiftId: "s2", status: "draft" },
        { id: "d3", shiftId: "s3", status: "published" },
      ],
      ["s2"],
    )
    expect(await mergeDraftAssignments(tx, "keep", "absorb")).toEqual({ moved: 3, discarded: 1 })
    expect(update).toHaveBeenCalledTimes(3)
    expect(updateFor(update, "d2")?.status).toBe("discarded")
  })
})

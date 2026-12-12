// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"
import { liveRoleNames } from "../question-role-data"

function fakeDb(rows: { roleName: string }[]) {
  const findMany = vi.fn().mockResolvedValue(rows)
  return { db: { shift: { findMany } }, findMany }
}

describe("liveRoleNames", () => {
  it("asks for the event's shifts that are not cancelled, distinct by roleName", async () => {
    const { db, findMany } = fakeDb([])
    await liveRoleNames(db, "event-1")
    expect(findMany).toHaveBeenCalledTimes(1)
    expect(findMany).toHaveBeenCalledWith({
      where: { eventId: "event-1", status: { not: "cancelled" } },
      select: { roleName: true },
      distinct: ["roleName"],
    })
  })

  it("returns the role names in the order received", async () => {
    const { db } = fakeDb([{ roleName: "Bar" }, { roleName: "Accueil" }, { roleName: "Parking" }])
    expect(await liveRoleNames(db, "event-1")).toEqual(["Bar", "Accueil", "Parking"])
  })

  it("gives an empty list for an event without shifts", async () => {
    const { db } = fakeDb([])
    expect(await liveRoleNames(db, "event-1")).toEqual([])
  })

  it("passes the event id it was given", async () => {
    const { db, findMany } = fakeDb([])
    await liveRoleNames(db, "event-2")
    expect(findMany.mock.calls[0]?.[0].where.eventId).toBe("event-2")
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"
import { MEMBER_HOURS_BATCH, memberListHoursInBatches } from "../member-list-hours-data"
import { memberListHours, volunteerHourEntries, type HourRegistration } from "../volunteer-hours"

// The hour columns of the members list, read a batch of members at a time (#1369): same figures
// as one read of everything, whatever the batch size, with a data set larger than one batch.

const ZONE = "Europe/Zurich"
const TODAY = "2026-12-12"

type Row = HourRegistration & { volunteerId: string }

function registration(volunteerId: string, n: number, over: Partial<Row> = {}, shift: Partial<Row["shift"]> = {}): Row {
  const day = String(1 + (n % 27)).padStart(2, "0")
  return {
    id: `${volunteerId}-${n}`, volunteerId, status: "active", checkedInAt: null, attendanceStatus: null, outsideVolunteering: false,
    shift: { id: `s-${volunteerId}-${n}`, roleName: "Accueil", label: "Matin", date: `2026-11-${day}`, startTime: "09:00", endTime: "12:00", status: "active", ...shift },
    event: { id: `e${n % 3}`, title: `Fête ${n % 3}`, kind: "benevolat" },
    ...over,
  }
}

// 450 members (more than two batches of 200): each with a few registrations of every kind.
const MEMBERS = Array.from({ length: 450 }, (_, i) => `m${String(i).padStart(3, "0")}`)
const ALL: Row[] = MEMBERS.flatMap((id, i) => {
  if (i % 50 === 7) return []
  return [
    registration(id, i, { checkedInAt: new Date("2026-11-02T08:00:00Z") }),
    registration(id, i + 1),
    // Parallel to the previous one on the same day: counted once.
    registration(id, i + 1, { id: `${id}-parallel` }, { id: `s-${id}-parallel`, startTime: "10:00", endTime: "13:00" }),
    registration(id, i + 2, { checkedInAt: new Date("2026-11-03T08:00:00Z"), attendanceStatus: "left_early" }),
    registration(id, i + 3, {}, { status: "cancelled" }),
    registration(id, i + 4, { status: "cancelled" }),
    // Upcoming: planned hours, never a participation.
    registration(id, i + 5, {}, { date: "2027-01-15" }),
    // Overnight, across the end of daylight saving time.
    registration(id, i + 6, { checkedInAt: new Date("2026-10-24T20:00:00Z") }, { date: "2026-10-24", startTime: "22:00", endTime: "04:00" }),
  ]
})

const expected = (id: string) => memberListHours(volunteerHourEntries(ALL.filter((r) => r.volunteerId === id), ZONE), TODAY)
const reader = () => vi.fn(async (ids: string[]) => ALL.filter((r) => ids.includes(r.volunteerId)))

describe("memberListHoursInBatches", () => {
  it("gives every member the figures of a single read of everything", async () => {
    const read = reader()
    const result = await memberListHoursInBatches(MEMBERS, read, ZONE, TODAY)
    expect(result.size).toBe(MEMBERS.length)
    for (const id of MEMBERS) expect(result.get(id), id).toEqual(expected(id))
    // Not all the same figures: the fixture exercises the rules.
    expect(result.get("m000")!.plannedMinutes).toBeGreaterThan(result.get("m000")!.attestedMinutes)
    expect(result.get("m000")!.endedEarlyCount).toBe(1)
    expect(result.get("m000")!.lastShiftDate).not.toBeNull()
  })

  it("reads the members a batch at a time, never more", async () => {
    const read = reader()
    await memberListHoursInBatches(MEMBERS, read, ZONE, TODAY)
    expect(read).toHaveBeenCalledTimes(Math.ceil(MEMBERS.length / MEMBER_HOURS_BATCH))
    for (const [ids] of read.mock.calls) expect(ids.length).toBeLessThanOrEqual(MEMBER_HOURS_BATCH)
    expect(read.mock.calls.flatMap(([ids]) => ids)).toEqual(MEMBERS)
  })

  it.each([1, 7, 200, 450, 1000])("gives the same figures with batches of %i", async (batchSize) => {
    const result = await memberListHoursInBatches(MEMBERS, reader(), ZONE, TODAY, batchSize)
    for (const id of MEMBERS) expect(result.get(id), id).toEqual(expected(id))
  })

  it("a member without any registration gets the empty figures, not a missing entry", async () => {
    const result = await memberListHoursInBatches(MEMBERS, reader(), ZONE, TODAY)
    expect(result.get("m007")).toEqual({ plannedMinutes: 0, attestedMinutes: 0, endedEarlyCount: 0, lastShiftDate: null, lastPresenceDate: null })
  })

  it("ignores a registration of a member it did not ask for, and reads nothing for no member", async () => {
    const stray = vi.fn(async () => [registration("someone-else", 1)])
    const result = await memberListHoursInBatches(["m000"], stray, ZONE, TODAY)
    expect([...result.keys()]).toEqual(["m000"])
    const none = vi.fn(async () => [])
    expect((await memberListHoursInBatches([], none, ZONE, TODAY)).size).toBe(0)
    expect(none).not.toHaveBeenCalled()
  })
})

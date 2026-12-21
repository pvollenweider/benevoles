// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, it, expect } from "vitest"
import { dayKey, outcomeOfStatus, seriesCandidates } from "../registration-series"

// Which days a series still has to produce (#1921), and the outcome of a date already held.

const shift = (id: string, day: string, extra: { startTime?: string; status?: string } = {}) => ({
  id, date: new Date(`${day}T00:00:00Z`), startTime: extra.startTime ?? "17:00", status: extra.status ?? "open",
})
const startsAt = (s: { date: Date; startTime: string }) => new Date(`${dayKey(s.date)}T${s.startTime}:00Z`)
const base = { startTime: "17:00", fromDay: new Date("2031-03-01"), untilDay: null as Date | null, loggedDays: [] as string[], startsAt, now: new Date("2031-03-04T10:00:00Z") }

describe("seriesCandidates", () => {
  it("keeps the open shifts of the slot inside the period, in date order", () => {
    const out = seriesCandidates({ ...base, untilDay: new Date("2031-03-18"), shifts: [shift("c", "2031-03-18"), shift("a", "2031-02-25"), shift("b", "2031-03-11"), shift("d", "2031-03-25")] })
    expect(out.map((s) => s.id)).toEqual(["b", "c"])
  })

  it("takes the whole rule when the series has no end", () => {
    expect(seriesCandidates({ ...base, shifts: [shift("a", "2031-03-11"), shift("b", "2031-12-30")] }).map((s) => s.id)).toEqual(["a", "b"])
  })

  it("leaves out another slot of the day, a closed shift and a day already logged", () => {
    const out = seriesCandidates({
      ...base,
      loggedDays: ["2031-03-18"],
      shifts: [shift("other", "2031-03-11", { startTime: "20:00" }), shift("closed", "2031-03-11", { status: "closed" }), shift("logged", "2031-03-18"), shift("ok", "2031-03-11")],
    })
    expect(out.map((s) => s.id)).toEqual(["ok"])
  })

  it("leaves out a shift that has started, even today", () => {
    const out = seriesCandidates({ ...base, now: new Date("2031-03-04T17:30:00Z"), shifts: [shift("today", "2031-03-04"), shift("next", "2031-03-11")] })
    expect(out.map((s) => s.id)).toEqual(["next"])
  })

  it("takes one shift per day when a rule left two at the same time", () => {
    expect(seriesCandidates({ ...base, shifts: [shift("a", "2031-03-11"), shift("b", "2031-03-11")] })).toHaveLength(1)
  })
})

describe("outcomeOfStatus", () => {
  it("maps a registration's status to the outcome of its date", () => {
    expect(outcomeOfStatus("active")).toBe("registered")
    expect(outcomeOfStatus("waiting")).toBe("waiting")
    expect(outcomeOfStatus("offered")).toBe("waiting")
    expect(outcomeOfStatus("requested")).toBe("requested")
    expect(outcomeOfStatus("unconfirmed")).toBe("requested")
  })
})

describe("seriesCandidates with one shift a day (#1921)", () => {
  it("takes the rule's day whatever its start, when the slot is not named", async () => {
    const { seriesCandidates } = await import("../registration-series")
    const shift = (day: string, startTime: string) => ({ id: day, date: new Date(`${day}T00:00:00Z`), startTime, status: "open" })
    const out = seriesCandidates({
      shifts: [shift("2031-03-04", "09:00"), shift("2031-03-11", "10:00")],
      startTime: null, fromDay: new Date("2031-03-01"), untilDay: null, loggedDays: [],
      startsAt: (s) => s.date, now: new Date("2031-03-01T00:00:00Z"),
    })
    expect(out.map((s) => s.id)).toEqual(["2031-03-04", "2031-03-11"])
  })
})

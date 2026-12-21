// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { publicSeriesOffers, signupSeriesChoices } from "../public-series-offer"

const rule = (over: Partial<{ startTime: string; endTime: string; slotMinutes: number; monthWeeks: number[] }> = {}) => ({
  weekdays: [2], everyWeeks: 1, monthWeeks: [], startTime: "17:00", endTime: "20:00", slotMinutes: 180,
  untilDate: new Date("2027-02-23T00:00:00Z"), ...over,
})
const shift = (id: string, date: string, over: Partial<{ startTime: string; status: string; recurrenceId: string | null; recurrence: ReturnType<typeof rule> | null }> = {}) => ({
  id, date: new Date(`${date}T00:00:00Z`), startTime: "17:00", status: "open", recurrenceId: "r1", recurrence: rule(), ...over,
})
const never = () => false

describe("publicSeriesOffers (#1921)", () => {
  it("offers the series on every date but the rule's last open one", () => {
    const offers = publicSeriesOffers([shift("a", "2027-01-05"), shift("b", "2027-01-12"), shift("c", "2027-01-19")], never)
    expect([...offers.keys()]).toEqual(["a", "b"])
    expect(offers.get("a")).toEqual({ key: "r1", weekdays: [2], everyWeeks: 1, monthWeeks: [], until: "2027-02-23" })
  })

  it("ignores later dates that are closed, cancelled or over", () => {
    const shifts = [shift("a", "2027-01-05"), shift("b", "2027-01-12", { status: "full_closed" }), shift("c", "2027-01-19")]
    expect(publicSeriesOffers(shifts, (s) => s.id === "c").size).toBe(0)
  })

  it("keeps slots apart when the rule has several a day", () => {
    const r = rule({ startTime: "08:00", endTime: "12:00", slotMinutes: 120 })
    const shifts = [
      shift("a8", "2027-01-05", { startTime: "08:00", recurrence: r }),
      shift("a10", "2027-01-05", { startTime: "10:00", recurrence: r }),
      shift("b8", "2027-01-12", { startTime: "08:00", recurrence: r }),
    ]
    const offers = publicSeriesOffers(shifts, never)
    expect([...offers.keys()]).toEqual(["a8"])
    expect(offers.get("a8")!.key).toBe("r1|08:00")
  })

  it("matches a one-slot rule by day, whatever the hours (a change of hours)", () => {
    const offers = publicSeriesOffers([shift("a", "2027-01-05"), shift("b", "2027-01-12", { startTime: "18:00" })], never)
    expect([...offers.keys()]).toEqual(["a"])
  })

  it("offers nothing on a shift without a rule", () => {
    expect(publicSeriesOffers([shift("a", "2027-01-05", { recurrenceId: null, recurrence: null }), shift("b", "2027-01-12")], never).size).toBe(0)
  })
})

describe("signupSeriesChoices (#1921)", () => {
  const offer = (key: string) => ({ key, weekdays: [2], everyWeeks: 1, monthWeeks: [], until: "2027-02-23" })
  const sel = (id: string, date: string, key: string | null, startTime = "17:00") =>
    ({ id, date, roleName: "Caisse", startTime, endTime: "20:00", series: key ? offer(key) : null })

  it("gives one box per rule and slot, from its earliest selected date", () => {
    const choices = signupSeriesChoices([sel("b", "2027-01-12", "r1"), sel("a", "2027-01-05", "r1"), sel("x", "2027-01-06", null)])
    expect(choices).toEqual([{ key: "r1", shiftId: "a", offer: offer("r1"), slot: { roleName: "Caisse", startTime: "17:00", endTime: "20:00" } }])
  })

  it("orders several boxes by date, then hour", () => {
    const choices = signupSeriesChoices([sel("p", "2027-01-06", "r2"), sel("q", "2027-01-05", "r1|10:00", "10:00"), sel("r", "2027-01-05", "r1|08:00", "08:00")])
    expect(choices.map((c) => c.key)).toEqual(["r1|08:00", "r1|10:00", "r2"])
  })

  it("is empty without an offer", () => {
    expect(signupSeriesChoices([sel("x", "2027-01-06", null)])).toEqual([])
  })
})

describe("successPath carries the series outcome (#1921)", async () => {
  const { successPath } = await import("../registration-success")
  it("adds series= only when the box was ticked", () => {
    const none = new URLSearchParams()
    expect(successPath("fete", { editToken: null }, none, false)).toBe("/fete/success")
    expect(successPath("fete", { series: "pending", emailConfirmation: true }, none, false)).toContain("series=pending")
    expect(successPath("fete", { series: 0, editToken: "t".repeat(32) }, none, false)).toContain("series=0")
  })
})

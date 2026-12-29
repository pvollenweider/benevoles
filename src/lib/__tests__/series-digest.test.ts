// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import {
  digestMonthDue, digestMonthName, digestSections, digestState, monthDays, nextMonth, routineRecapNeeded,
} from "../series-digest"

describe("digestMonthDue", () => {
  const zurich = "Europe/Zurich"

  it("is nothing before the 25th", () => {
    expect(digestMonthDue(new Date("2026-12-24T20:00:00Z"), zurich)).toBeNull()
  })

  it("waits for 8:00 on the 25th, in the organisation's zone", () => {
    // 06:30 UTC = 07:30 in Zurich (winter): too early.
    expect(digestMonthDue(new Date("2026-12-25T06:30:00Z"), zurich)).toBeNull()
    expect(digestMonthDue(new Date("2026-12-25T07:00:00Z"), zurich)).toBe("2027-01")
  })

  it("catches up until the last day of the month", () => {
    expect(digestMonthDue(new Date("2026-12-31T22:30:00Z"), zurich)).toBe("2027-01")
    // Midnight passed in Zurich: January has begun, its digest window is over.
    expect(digestMonthDue(new Date("2026-12-31T23:30:00Z"), zurich)).toBeNull()
  })

  it("reads the day in the zone, not in UTC", () => {
    // 24 November 23:30 UTC is already the 25th at 08:30 in Auckland (UTC+13 in summer).
    expect(digestMonthDue(new Date("2026-11-24T19:30:00Z"), "Pacific/Auckland")).toBe("2026-12")
    expect(digestMonthDue(new Date("2026-11-24T19:30:00Z"), zurich)).toBeNull()
  })

  it("turns the year", () => {
    expect(nextMonth("2026-12")).toBe("2027-01")
    expect(nextMonth("2027-01")).toBe("2027-02")
  })
})

describe("monthDays and digestMonthName", () => {
  it("gives the first and last day, February included", () => {
    expect(monthDays("2027-02")).toEqual({ first: "2027-02-01", last: "2027-02-28" })
    expect(monthDays("2028-02")).toEqual({ first: "2028-02-01", last: "2028-02-29" })
    expect(monthDays("2027-12")).toEqual({ first: "2027-12-01", last: "2027-12-31" })
  })

  it("names the month in French", () => {
    expect(digestMonthName("2027-01")).toBe("janvier")
    expect(digestMonthName("2027-08")).toBe("août")
  })
})

describe("digestSections", () => {
  const caisse = { title: "Chaque jeudi · Caisse" }
  const H = "17:00–20:00"

  it("lists held dates with their state, then dates to come, in order", () => {
    const sections = digestSections([{
      ...caisse,
      held: [{ day: "2027-01-14", status: "waiting", hours: H }, { day: "2027-01-07", status: "active", hours: H }],
      expected: [{ day: "2027-01-28", hours: H }, { day: "2027-01-21", hours: H }],
    }])
    expect(sections).toEqual([{ ...caisse, hours: H, lines: [
      { day: "2027-01-07", state: "place" },
      { day: "2027-01-14", state: "waiting" },
      { day: "2027-01-21", state: "expected" },
      { day: "2027-01-28", state: "expected" },
    ] }])
  })

  it("gives a date its own hours when they differ from the section's", () => {
    const sections = digestSections([{
      ...caisse,
      held: [{ day: "2027-01-07", status: "active", hours: H }, { day: "2027-01-14", status: "active", hours: "18:00–21:00" }],
      expected: [],
    }])
    expect(sections?.[0]).toEqual({ ...caisse, hours: H, lines: [
      { day: "2027-01-07", state: "place" },
      { day: "2027-01-14", state: "place", hours: "18:00–21:00" },
    ] })
  })

  it("drops a date no longer the person's, and never lists it again as to come", () => {
    const sections = digestSections([{
      ...caisse,
      held: [{ day: "2027-01-07", status: "cancelled", hours: H }, { day: "2027-01-14", status: "gone", hours: H }, { day: "2027-01-21", status: "active", hours: H }],
      expected: [{ day: "2027-01-07", hours: H }],
    }])
    expect(sections?.[0].lines).toEqual([{ day: "2027-01-21", state: "place" }])
  })

  it("sends nothing for a month without any date", () => {
    expect(digestSections([{ ...caisse, held: [], expected: [] }])).toBeNull()
    expect(digestSections([{ ...caisse, held: [{ day: "2027-01-07", status: "cancelled", hours: H }], expected: [] }])).toBeNull()
    expect(digestSections([])).toBeNull()
  })

  it("orders series by their first date and leaves out an empty one", () => {
    const sections = digestSections([
      { ...caisse, held: [{ day: "2027-01-07", status: "active", hours: H }], expected: [] },
      { title: "Le 1er samedi du mois · Réception", held: [{ day: "2027-01-02", status: "requested", hours: "09:00–12:00" }], expected: [] },
      { title: "Chaque lundi · Tri", held: [], expected: [] },
    ])
    expect(sections?.map((s) => [s.title, s.hours])).toEqual([["Le 1er samedi du mois · Réception", "09:00–12:00"], ["Chaque jeudi · Caisse", H]])
  })
})

describe("digest states", () => {
  it("maps registration statuses", () => {
    expect(digestState("active")).toBe("place")
    expect(digestState("offered")).toBe("waiting")
    expect(digestState("unconfirmed")).toBe("request")
    expect(digestState("cancelled")).toBeNull()
  })

  it("never presents a date to come as a place", () => {
    const t = textsOf("seriesEmails")
    expect(t("state.expected")).toContain("place non garantie")
    expect(t("state.registered")).toBe("place confirmée")
  })
})

describe("routineRecapNeeded", () => {
  it("emails what needs attention only", () => {
    expect(routineRecapNeeded("refused")).toBe(true)
    expect(routineRecapNeeded("waiting")).toBe(true)
    expect(routineRecapNeeded("registered")).toBe(false)
    expect(routineRecapNeeded("requested")).toBe(false)
  })
})

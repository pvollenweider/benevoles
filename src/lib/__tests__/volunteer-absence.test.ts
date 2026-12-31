// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import {
  ABSENCE_MAX_DAYS, absenceLastDay, absenceLengthDays, absencesOverlap,
  checkAbsenceRange, dayInAbsences, isDayKey, todayInZone,
} from "../volunteer-absence"
import { frenchAbsences } from "../member-absence-answer"

describe("isDayKey", () => {
  it("takes real calendar days only", () => {
    expect(isDayKey("2027-03-03")).toBe(true)
    expect(isDayKey("2028-02-29")).toBe(true)
    expect(isDayKey("2027-02-29")).toBe(false)
    expect(isDayKey("2027-02-30")).toBe(false)
    expect(isDayKey("2027-3-3")).toBe(false)
    expect(isDayKey("")).toBe(false)
    expect(isDayKey(null)).toBe(false)
    expect(isDayKey(20270303)).toBe(false)
  })
})

describe("todayInZone", () => {
  it("is the calendar day of the organisation, not of the server", () => {
    // 23:30 UTC on 31 December is already 1 January in Zurich.
    const now = new Date("2026-12-31T23:30:00Z")
    expect(todayInZone(now, "Europe/Zurich")).toBe("2027-01-01")
    expect(todayInZone(now, "America/Montreal")).toBe("2026-12-31")
  })
})

describe("checkAbsenceRange", () => {
  const today = "2027-03-01"

  it("accepts a range from today on, one day included", () => {
    expect(checkAbsenceRange({ fromDay: "2027-03-03", untilDay: "2027-04-15" }, today)).toEqual({ fromDay: "2027-03-03", untilDay: "2027-04-15" })
    expect(checkAbsenceRange({ fromDay: today, untilDay: today }, today)).toEqual({ fromDay: today, untilDay: today })
  })

  it("refuses a missing or malformed day, a past start, an end before the start", () => {
    expect(checkAbsenceRange({ fromDay: "2027-03-03" }, today)).toBe("invalid")
    expect(checkAbsenceRange({ fromDay: "03/03/2027", untilDay: "2027-04-15" }, today)).toBe("invalid")
    expect(checkAbsenceRange({ fromDay: "2027-02-28", untilDay: "2027-03-10" }, today)).toBe("past")
    expect(checkAbsenceRange({ fromDay: "2027-03-10", untilDay: "2027-03-09" }, today)).toBe("order")
  })

  it("caps an absence at one year, to catch a wrong year", () => {
    expect(checkAbsenceRange({ fromDay: today, untilDay: absenceLastDay(today) }, today)).not.toBeTypeOf("string")
    expect(absenceLengthDays({ fromDay: today, untilDay: absenceLastDay(today) })).toBe(ABSENCE_MAX_DAYS)
    expect(checkAbsenceRange({ fromDay: today, untilDay: "2028-03-02" }, today)).toBe("too_long")
  })

  it("has a French message for every refusal", () => {
    for (const error of ["invalid", "past", "order", "too_long", "overlap"] as const) expect(frenchAbsences(`refused.${error}`)).toMatch(/\.$/)
  })
})

describe("absencesOverlap and dayInAbsences", () => {
  const a = { fromDay: "2027-03-03", untilDay: "2027-04-15" }

  it("counts shared end days as overlap, adjacent ranges as not", () => {
    expect(absencesOverlap(a, { fromDay: "2027-04-15", untilDay: "2027-05-01" })).toBe(true)
    expect(absencesOverlap(a, { fromDay: "2027-02-01", untilDay: "2027-03-03" })).toBe(true)
    expect(absencesOverlap(a, { fromDay: "2027-03-10", untilDay: "2027-03-11" })).toBe(true)
    expect(absencesOverlap(a, { fromDay: "2027-04-16", untilDay: "2027-05-01" })).toBe(false)
    expect(absencesOverlap(a, { fromDay: "2027-02-01", untilDay: "2027-03-02" })).toBe(false)
  })

  it("includes both ends of each range", () => {
    expect(dayInAbsences("2027-03-03", [a])).toBe(true)
    expect(dayInAbsences("2027-04-15", [a])).toBe(true)
    expect(dayInAbsences("2027-03-02", [a])).toBe(false)
    expect(dayInAbsences("2027-04-16", [a])).toBe(false)
    expect(dayInAbsences("2027-03-10", [])).toBe(false)
  })
})

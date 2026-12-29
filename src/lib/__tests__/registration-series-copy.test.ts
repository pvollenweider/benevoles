// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, it, expect } from "vitest"
import { readSignupSeriesOutcome, seriesActionLabel, seriesSlotHint, seriesStopLabel, seriesTitle, seriesUntil } from "../registration-series-copy"

// The words of a series of dates in the emails and for the organiser (#1921).

const tuesdays = { weekdays: [2], everyWeeks: 1, monthWeeks: [] }
const firstSaturday = { weekdays: [6], everyWeeks: 1, monthWeeks: [1] }

describe("series actions and title", () => {
  it("says the rhythm of the rule in the action, the stop and the title", () => {
    expect(seriesActionLabel(tuesdays)).toBe("Venir chaque mardi")
    expect(seriesStopLabel(tuesdays)).toBe("Ne plus venir chaque mardi")
    expect(seriesActionLabel({ ...tuesdays, everyWeeks: 2 })).toBe("Venir un mardi sur deux")
    expect(seriesActionLabel(firstSaturday)).toBe("Venir le 1er samedi du mois")
    expect(seriesTitle(tuesdays, "Caisse")).toBe("Chaque mardi · Caisse")
  })

  it("tells two offers of the same day apart for a screen reader", () => {
    expect(seriesSlotHint({ roleName: "Bar", startTime: "18:00", endTime: "22:00" })).toBe(" (Bar, 18:00–22:00)")
  })

  it("gives the end date, with the year only when it is another one", () => {
    const now = new Date("2031-03-01T10:00:00Z")
    expect(seriesUntil("2031-06-30", now)).toBe("30 juin")
    expect(seriesUntil("2032-01-31", now)).toBe("31 janvier 2032")
  })
})

describe("the form's outcome in the confirmation page's address (#1921)", () => {
  it("reads back only what the form can set", () => {
    expect(readSignupSeriesOutcome("pending")).toBe("pending")
    expect(readSignupSeriesOutcome("link")).toBe("link")
    expect(readSignupSeriesOutcome("12")).toBe(12)
    expect(readSignupSeriesOutcome("-1")).toBeNull()
    expect(readSignupSeriesOutcome("<b>")).toBeNull()
    expect(readSignupSeriesOutcome(null)).toBeNull()
  })
})

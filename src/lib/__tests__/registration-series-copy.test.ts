// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, it, expect } from "vitest"
import { linkAfterStop, registrationsOutsideSeries, readSignupSeriesOutcome, seriesActionLabel, seriesSlotHint, seriesStopLabel, seriesTitle, seriesUntil } from "../registration-series-copy"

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

describe("registrationsOutsideSeries", () => {
  const date = (id: string) => ({ day: "2031-03-04", outcome: "registered", reason: null, past: false, registration: { id, status: "active", waitingPosition: null, volunteerIsMine: true, selfCancel: { allowed: true } } })
  const refused = { ...date("x"), outcome: "refused", registration: null }
  const ids = (regs: { id: string; seriesId?: string | null }[], series: Parameters<typeof registrationsOutsideSeries>[1]) => registrationsOutsideSeries(regs, series).map((r) => r.id)

  it("keeps single registrations, and those of a series no longer listed", () => {
    expect(ids([{ id: "a" }, { id: "b", seriesId: "stopped" }, { id: "c", seriesId: "s1" }], [{ id: "s1", dates: [date("c"), refused] }])).toEqual(["a", "b"])
  })

  it("shows once a date kept from a stopped series and followed again in a new one", () => {
    expect(ids([{ id: "kept", seriesId: "stopped" }], [{ id: "s2", dates: [date("kept")] }])).toEqual([])
  })

  it("never shows apart a registration of a listed series, even when its date is not in the card", () => {
    expect(ids([{ id: "c", seriesId: "s1" }], [{ id: "s1", dates: [] }])).toEqual([])
  })
})

describe("linkAfterStop", () => {
  const reg = (id: string, day: string, seriesId: string | null = "s1") => ({ id, editToken: `tok-${id}`, seriesId, shift: { date: `${day}T00:00:00.000Z` } })
  const page = (registrations: ReturnType<typeof reg>[], pastId?: string) => ({
    registrations,
    series: [{ id: "s1", dates: registrations.map((r) => ({ day: r.shift.date.slice(0, 10), outcome: "registered", reason: null, past: r.id === pastId, registration: { id: r.id, status: "active", waitingPosition: null, volunteerIsMine: true, selfCancel: { allowed: true } } })) }],
  })

  it("keeps the page's link while its registration is still held", () => {
    expect(linkAfterStop(page([reg("a", "2031-03-04"), reg("b", "2031-03-05", null)]), "s1", [], "tok-b")).toBe("tok-b")
    expect(linkAfterStop(page([reg("a", "2031-03-04"), reg("b", "2031-03-11")]), "s1", ["2031-03-04"], "tok-a")).toBe("tok-a")
  })

  it("else goes on with another registration left: another slot, a past date, one kept", () => {
    expect(linkAfterStop(page([reg("a", "2031-03-04"), reg("b", "2031-03-05", null)]), "s1", [], "tok-a")).toBe("tok-b")
    expect(linkAfterStop(page([reg("p", "2031-02-25"), reg("a", "2031-03-04")], "p"), "s1", [], "tok-a")).toBe("tok-p")
    expect(linkAfterStop(page([reg("a", "2031-03-04"), reg("b", "2031-03-11")]), "s1", ["2031-03-11"], "tok-a")).toBe("tok-b")
  })

  it("is null when the stop cancelled everything", () => {
    expect(linkAfterStop(page([reg("a", "2031-03-04"), reg("b", "2031-03-11")]), "s1", [], "tok-a")).toBeNull()
  })
})

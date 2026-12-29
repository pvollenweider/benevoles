// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { addDays, notOpenYetMessage, openHorizonDay, shiftOpenForSignup, shiftOpensOn } from "@/lib/registration-window"

describe("rolling opening window (#1922)", () => {
  it("opens everything without a setting", () => {
    expect(openHorizonDay(new Date("2027-03-01T10:00:00Z"), null, "Europe/Zurich")).toBeNull()
    expect(shiftOpenForSignup("2099-01-01", new Date("2027-03-01T10:00:00Z"), null, "Europe/Zurich")).toBe(true)
  })

  it("counts N weeks from today in the organisation's zone, horizon included", () => {
    const now = new Date("2027-03-01T10:00:00Z")
    expect(openHorizonDay(now, 6, "Europe/Zurich")).toBe("2027-04-12")
    expect(shiftOpenForSignup("2027-04-12", now, 6, "Europe/Zurich")).toBe(true)
    expect(shiftOpenForSignup(new Date("2027-04-13T00:00:00Z"), now, 6, "Europe/Zurich")).toBe(false)
  })

  it("moves at local midnight, not UTC midnight", () => {
    // 23:30 UTC on 1 March is already 2 March in Zurich, still 1 March in New York.
    const now = new Date("2027-03-01T23:30:00Z")
    expect(openHorizonDay(now, 1, "Europe/Zurich")).toBe("2027-03-09")
    expect(openHorizonDay(now, 1, "America/New_York")).toBe("2027-03-08")
    // 05:00 UTC on 2 March is still 1 March in Los Angeles, already 2 March in Auckland... (next day).
    expect(openHorizonDay(new Date("2027-03-02T05:00:00Z"), 1, "America/Los_Angeles")).toBe("2027-03-08")
    expect(openHorizonDay(new Date("2027-03-02T05:00:00Z"), 1, "Pacific/Auckland")).toBe("2027-03-09")
  })

  it("adds calendar days across DST changes and year ends", () => {
    expect(openHorizonDay(new Date("2027-03-27T12:00:00Z"), 1, "Europe/Zurich")).toBe("2027-04-03")
    expect(openHorizonDay(new Date("2027-10-30T12:00:00Z"), 1, "Europe/Zurich")).toBe("2027-11-06")
    expect(addDays("2027-12-28", 7)).toBe("2028-01-04")
    expect(addDays("2028-02-25", 7)).toBe("2028-03-03")
  })

  it("says when a shift beyond the window opens", () => {
    expect(shiftOpensOn("2027-05-10", 6)).toBe("2027-03-29")
    expect(notOpenYetMessage("Caisse", "2027-03-29")).toBe("Le créneau \"Caisse\" n'est pas encore ouvert aux inscriptions : il ouvre le lundi 29 mars. Recharge la page.")
  })
})

describe("rolling window elsewhere (#1922)", () => {
  it("a share link never opens a shift beyond the window, even accepting after close", async () => {
    const { shiftShareBooking } = await import("@/lib/shift-share-links")
    const now = new Date("2027-03-01T10:00:00Z")
    const shift = { status: "open", date: "2027-04-20", startTime: "17:00", endTime: "20:00", capacity: 3 }
    const event = { publicStatus: "published", registrationsOpen: false, openWeeksAhead: 6 }
    expect(shiftShareBooking({ event, shift, occupied: 0, acceptsAfterClose: true, now, timeZone: "Europe/Zurich" })).toEqual({ bookable: false, reason: "beyond_window" })
    expect(shiftShareBooking({ event, shift: { ...shift, date: "2027-04-12" }, occupied: 0, acceptsAfterClose: true, now, timeZone: "Europe/Zurich" })).toEqual({ bookable: true })
  })

  it("the series preview says when later dates start, never how they will turn out", async () => {
    const { seriesLaterText } = await import("@/lib/registration-series-copy")
    const { seriesPreviewSentence } = await import("@/lib/series-texts")
    const t = (await import("@/i18n/testing")).textsOf("series")
    expect(seriesLaterText(null)).toBeNull()
    expect(seriesPreviewSentence({ total: 2, free: 1, waiting: 0, full: 0, mine: 1, laterFrom: "2027-04-13" }, t)).toBe("2 dates : 1 avec une place libre, 1 déjà dans tes créneaux. Les dates à partir du mardi 13 avril ne sont pas encore ouvertes : elles seront traitées à leur ouverture.")
    expect(seriesPreviewSentence({ total: 0, free: 0, waiting: 0, full: 0, mine: 0, laterFrom: "2027-04-13" }, t)).toBe("Aucune date ouverte pour l'instant. Les dates à partir du mardi 13 avril ne sont pas encore ouvertes : elles seront traitées à leur ouverture.")
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { OPEN_WEEKS_ERROR, openWeeksError, openWeeksFormFrom, openWeeksHint, openWeeksPayload, rollingWindowLine } from "@/lib/open-weeks-form"

describe("rolling window in the event form (#1922)", () => {
  it("starts off with six weeks ready, or from the saved value", () => {
    expect(openWeeksFormFrom(null)).toEqual({ on: false, weeks: "6" })
    expect(openWeeksFormFrom(8)).toEqual({ on: true, weeks: "8" })
  })

  it("saves null when off, whole weeks from 1 to 52 when on, nothing while wrong", () => {
    expect(openWeeksPayload({ on: false, weeks: "abc" })).toBeNull()
    expect(openWeeksPayload({ on: true, weeks: " 8 " })).toBe(8)
    for (const bad of ["", "0", "53", "2.5", "-1", "6 semaines"]) {
      expect(openWeeksPayload({ on: true, weeks: bad }), bad).toBeUndefined()
      expect(openWeeksError({ on: true, weeks: bad }), bad).toBe(OPEN_WEEKS_ERROR)
    }
    expect(openWeeksError({ on: false, weeks: "" })).toBeNull()
  })

  it("says up to which day shifts are open today", () => {
    const now = new Date("2027-03-01T10:00:00Z")
    expect(openWeeksHint({ on: true, weeks: "6" }, now, "Europe/Zurich")).toBe("Aujourd'hui, les créneaux jusqu'au lundi 12 avril sont ouverts aux inscriptions.")
    expect(openWeeksHint({ on: true, weeks: "0" }, now, "Europe/Zurich")).toBeNull()
    expect(openWeeksHint({ on: false, weeks: "6" }, now, "Europe/Zurich")).toBeNull()
  })

  it("the public line says how far ahead, only when dates are held back", () => {
    expect(rollingWindowLine(null)).toBeNull()
    expect(rollingWindowLine({ weeks: 6, hiddenFrom: null })).toBeNull()
    expect(rollingWindowLine({ weeks: 6, hiddenFrom: "2027-04-13" })).toBe("Les créneaux ouvrent 6 semaines à l'avance : les suivants, à partir du mardi 13 avril, s'ouvriront au fil des jours.")
    expect(rollingWindowLine({ weeks: 1, hiddenFrom: "2027-04-13" })).toMatch(/^Les créneaux ouvrent 1 semaine à l'avance/)
  })
})

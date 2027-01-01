// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { openWeeksError, openWeeksFormFrom, openWeeksHint, openWeeksPayload } from "@/lib/open-weeks-form"
import { textsOf } from "@/i18n/testing"

const t = textsOf("eventForm")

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
      expect(openWeeksError(t, { on: true, weeks: bad }), bad).toBe("Entre 1 et 52 semaines entières.")
    }
    expect(openWeeksError(t, { on: false, weeks: "" })).toBeNull()
  })

  it("says up to which day shifts are open today", () => {
    const now = new Date("2027-03-01T10:00:00Z")
    expect(openWeeksHint(t, { on: true, weeks: "6" }, now, "Europe/Zurich")).toBe("Aujourd'hui, les créneaux jusqu'au lundi 12 avril sont ouverts aux inscriptions.")
    expect(openWeeksHint(t, { on: true, weeks: "0" }, now, "Europe/Zurich")).toBeNull()
    expect(openWeeksHint(t, { on: false, weeks: "6" }, now, "Europe/Zurich")).toBeNull()
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { isoDay } from "../iso-day"
import { isoDay as fromOperatorActivity } from "../operator-activity"

describe("isoDay", () => {
  it("keeps a YYYY-MM-DD string as it is", () => {
    expect(isoDay("2031-07-11")).toBe("2031-07-11")
  })

  it("keeps the day of a date-time string without parsing it", () => {
    expect(isoDay("2031-07-11T00:00:00.000Z")).toBe("2031-07-11")
    // Not converted to UTC: the first ten characters are the stored day.
    expect(isoDay("2031-07-11T23:30:00+02:00")).toBe("2031-07-11")
  })

  it("reads a Date in UTC", () => {
    expect(isoDay(new Date("2031-07-11T00:00:00Z"))).toBe("2031-07-11")
    expect(isoDay(new Date("2031-07-11T23:59:59Z"))).toBe("2031-07-11")
    expect(isoDay(new Date("2031-07-12T00:30:00+02:00"))).toBe("2031-07-11")
  })

  it("is the function operator-activity still exports", () => {
    expect(fromOperatorActivity).toBe(isoDay)
  })
})

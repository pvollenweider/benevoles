// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

// A process or browser west of UTC (#1595): a shift's day is stored as midnight UTC, so reading it
// in the local zone gives the day before. The leader page, the sign-up email and the waitlist
// confirmation email format it with formatCalendarDay, which reads it in UTC.
process.env.TZ = "America/Montreal"

import { describe, it, expect } from "vitest"
import { formatCalendarDay } from "../utils"

const SHIFT_DAY = new Date("2026-06-14T00:00:00Z") // a Sunday

describe("formatCalendarDay west of UTC", () => {
  it("runs in a zone where the local reading gives the day before", () => {
    expect(SHIFT_DAY.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })).toBe("samedi 13 juin")
  })

  it("keeps the stored day for a Date (the public routes)", () => {
    expect(formatCalendarDay(SHIFT_DAY)).toBe("dimanche 14 juin")
  })

  it("keeps the stored day for the JSON string the leader page receives", () => {
    expect(formatCalendarDay(SHIFT_DAY.toISOString())).toBe("dimanche 14 juin")
  })

  it("keeps the stored day for a YYYY-MM-DD key", () => {
    expect(formatCalendarDay("2026-06-14")).toBe("dimanche 14 juin")
  })
})

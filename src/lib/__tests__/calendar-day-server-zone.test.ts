// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// #1581: a shift's day and an event's dates are stored at midnight UTC. Read in the zone of the
// Node process, they came out one day early in emails and exports on a server west of UTC.
process.env.TZ = "America/New_York"

import fs from "fs"
import path from "path"
import { describe, expect, it } from "vitest"
import { formatCalendarDay, formatNumericCalendarDay, formatShortDate } from "../utils"

const STORED_DAY = new Date("2026-07-11T00:00:00Z")

describe("a stored calendar day on a server west of UTC", () => {
  it("runs in a western zone, where the local day of the stored value is the day before", () => {
    expect(STORED_DAY.getDate()).toBe(10)
  })

  it("is written as its own day by the shared helpers", () => {
    expect(formatCalendarDay(STORED_DAY)).toBe("samedi 11 juillet")
    expect(formatCalendarDay("2026-07-11T00:00:00.000Z")).toBe("samedi 11 juillet")
    expect(formatNumericCalendarDay(STORED_DAY)).toBe("11/07/2026")
    expect(formatShortDate(STORED_DAY)).toBe("11 juillet 2026")
  })

  // The modules that write a shift's day or an event's date into an email, a message or the PDF
  // export: none formats a stored day in the zone of the process again.
  const MODULES = [
    "signup-notifications.ts", "waitlist.ts", "withdrawal-notifications.ts", "targeted-message-build.ts",
    "sector-leaders.ts", "reminder-occurrence-delivery.ts", "link-regeneration.ts", "member-address-revocation.ts",
    "shift-cancel.ts", "notifications/added-shifts-confirmation.ts", "pdf-export-gantt.ts",
  ]
  it.each(MODULES)("%s formats stored days in UTC", (file) => {
    const source = fs.readFileSync(path.join(__dirname, "..", file), "utf-8")
    const calls = source.split("\n").filter((line) => /dateText\([^,]*(\.date|[sS]tartDate|[eE]ndDate|\bd)\b[^,]*,/.test(line))
    for (const line of calls) expect(line, file).toContain('timeZone: "UTC"')
  })

  it("the event log labels a shift by its own day", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "event-log-read.ts"), "utf-8")
    expect(source).toMatch(/const shiftDateFmt = \(d: Date\) => dateText\(d, currentLocale\(\), \{ timeZone: "UTC"/)
  })
})

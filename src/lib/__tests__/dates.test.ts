// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { execSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { dateText, dayOfMonthText } from "../dates"

const FIRST = new Date("2026-06-01T07:05:00Z")
const LONG = { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" } as const

describe("dateText writes a day and an hour (#1981)", () => {
  it("says « 1er » for the first day of a month in letters", () => {
    expect(dateText(FIRST, "fr", LONG)).toBe("lundi 1er juin")
    expect(dateText(FIRST, "fr", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })).toBe("1er juin 2026")
    expect(dateText(FIRST, "fr-x-pseudo", LONG)).toBe("lundi 1er juin")
  })

  it("leaves the other days, digits and hours alone", () => {
    expect(dateText(new Date("2026-06-21T00:00:00Z"), "fr", LONG)).toBe("dimanche 21 juin")
    expect(dateText(FIRST, "fr", { timeZone: "UTC" })).toBe("01/06/2026")
    expect(dateText(FIRST, "fr", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" })).toBe("09:05")
    expect(dateText(FIRST, "fr", { timeZone: "UTC", month: "long", year: "numeric" })).toBe("juin 2026")
  })

  it("writes the other languages their own way", () => {
    expect(dateText(FIRST, "de", LONG)).toBe("Montag, 1. Juni")
    expect(dayOfMonthText(FIRST, "de", "UTC")).toBe("1")
  })

  it("writes an English day the same way with and without its year", () => {
    expect(dateText(FIRST, "en", LONG)).toBe("Monday 1 June")
    expect(dateText(FIRST, "en", { ...LONG, year: "numeric" })).toBe("Monday 1 June 2026")
    expect(dateText(FIRST, "en", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" })).toBe("Mon 1 Jun 2026")
  })

  it("does not throw on a wrong date", () => {
    expect(dateText(new Date("x"), "fr", LONG)).toBe("Invalid Date")
  })

  it("reads the day in the zone it is given", () => {
    const late = new Date("2026-05-31T22:30:00Z")
    expect(dateText(late, "fr", { ...LONG, timeZone: "Europe/Zurich" })).toBe("lundi 1er juin")
    expect(dateText(late, "fr", LONG)).toBe("dimanche 31 mai")
    expect(dayOfMonthText(late, "fr", "Europe/Zurich")).toBe("1er")
  })
})

it("no other file writes a French date by itself", () => {
  const files = execSync("git ls-files --cached --others --exclude-standard src", { encoding: "utf8" }).split("\n")
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|__integration__|^src\/lib\/dates\.ts$/.test(f))
  const own = /\.toLocale(Date|Time)String\(\s*(["'`]fr|undefined|\))|\bDateTimeFormat\(\s*(["'`]fr|undefined|\))|toLocaleString\(\s*["'`]fr[^)]*\{[^)]*(day|hour|month|Style|timeZone)/
  expect(files.filter((f) => own.test(readFileSync(f, "utf8")))).toEqual([])
})

// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { compareCodeUnits, compareNumbers } from "../sort-order"

describe("compareCodeUnits", () => {
  it("gives exactly the order of sort() with no argument", () => {
    const values = ["b", "a", "B", "é", "e", "10", "9", "", "a-b", "a_b", "Z", "ä", "cuid2abc", "cuid1xyz"]
    expect([...values].sort(compareCodeUnits)).toEqual([...values].sort())
  })

  it("sorts ISO dates chronologically", () => {
    expect(["2026-12-01", "2026-02-28", "2025-12-31"].sort(compareCodeUnits)).toEqual(["2025-12-31", "2026-02-28", "2026-12-01"])
  })

  it("does not depend on the locale (uppercase before lowercase, accents after ASCII)", () => {
    expect(["é", "f", "E", "e"].sort(compareCodeUnits)).toEqual(["E", "e", "f", "é"])
  })

  it("returns 0 for equal strings", () => {
    expect(compareCodeUnits("abc", "abc")).toBe(0)
  })
})

describe("compareNumbers", () => {
  it("sorts numbers numerically, where sort() alone puts 10 before 9", () => {
    expect([10, 9, 1, 100].sort(compareNumbers)).toEqual([1, 9, 10, 100])
  })

  it("keeps weekday numbers in order", () => {
    expect([7, 1, 3].sort(compareNumbers)).toEqual([1, 3, 7])
  })
})

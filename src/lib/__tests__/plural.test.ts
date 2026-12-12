// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { plural, pluralSuffix } from "../plural"

describe("pluralSuffix", () => {
  it("returns empty string for 0", () => {
    expect(pluralSuffix(0)).toBe("")
  })

  it("returns empty string for 1", () => {
    expect(pluralSuffix(1)).toBe("")
  })

  it("returns 's' for 2", () => {
    expect(pluralSuffix(2)).toBe("s")
  })
})

describe("plural", () => {
  it("writes zero with the singular", () => {
    expect(plural(0, "place", "places")).toBe("0 place")
  })

  it("writes one with the singular", () => {
    expect(plural(1, "place", "places")).toBe("1 place")
  })

  it("writes two and more with the plural", () => {
    expect(plural(2, "place", "places")).toBe("2 places")
    expect(plural(12, "créneau", "créneaux")).toBe("12 créneaux")
  })
})

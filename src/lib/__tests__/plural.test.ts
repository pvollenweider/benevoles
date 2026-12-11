// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { pluralSuffix } from "../plural"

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

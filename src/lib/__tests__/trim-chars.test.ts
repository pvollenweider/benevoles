// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { trimChars, trimEndChars, trimStartChars } from "../trim-chars"

describe("trimEndChars", () => {
  it("matches the regular expressions it replaces", () => {
    for (const s of ["", "/", "///", "https://x.org", "https://x.org/", "https://x.org///", "a/b/"]) {
      expect(trimEndChars(s, "/")).toBe(s.replace(/\/+$/, ""))
    }
    for (const s of ["Salle 3.", "Salle 3?!", "Salle 3…", "Salle 3", "...", ""]) {
      expect(trimEndChars(s, ".!?…")).toBe(s.replace(/[.!?…]+$/, ""))
    }
  })

  it("stays fast on a long run that does not reach the end", () => {
    const text = "/".repeat(200_000) + "x"
    const started = performance.now()
    expect(trimEndChars(text, "/")).toBe(text)
    expect(performance.now() - started).toBeLessThan(200)
  })
})

describe("trimStartChars and trimChars", () => {
  it("trims the start, or both ends, like /^-+|-+$/g", () => {
    for (const s of ["", "-", "---", "-a-b-", "--a--", "a", "a-b"]) {
      expect(trimChars(s, "-")).toBe(s.replace(/^-+|-+$/g, ""))
    }
    expect(trimStartChars("//api/x/", "/")).toBe("api/x/")
    expect(trimChars("..sentry.io..", ".")).toBe("sentry.io")
  })
})

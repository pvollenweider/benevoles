// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { emailEqualsInsensitive, escapeLikePattern } from "../email-lookup"

describe("escapeLikePattern (#1780)", () => {
  it("escapes the LIKE wildcards and the escape character", () => {
    expect(escapeLikePattern("marie_dupont@example.org")).toBe("marie\\_dupont@example.org")
    expect(escapeLikePattern("100%@example.org")).toBe("100\\%@example.org")
    expect(escapeLikePattern("a\\b@example.org")).toBe("a\\\\b@example.org")
  })

  it("leaves an address without metacharacters unchanged", () => {
    expect(escapeLikePattern("marie.dupont@example.org")).toBe("marie.dupont@example.org")
  })
})

describe("emailEqualsInsensitive (#1780)", () => {
  it("trims, escapes and keeps the case-insensitive mode", () => {
    expect(emailEqualsInsensitive("  Marie_Dupont@Example.org ")).toEqual({ equals: "Marie\\_Dupont@Example.org", mode: "insensitive" })
  })
})

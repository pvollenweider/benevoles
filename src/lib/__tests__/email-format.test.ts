// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { looksLikeEmail } from "../email-format"

const OLD = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

describe("looksLikeEmail", () => {
  it("gives the same answers as the regular expression it replaces", () => {
    const cases = [
      "nom@exemple.org", "a.b+c@sous.domaine.ch", "a@b.c", "a@b.", "a@.b", "a@b..c", "a@.b.c", "@b.c",
      "a@b", "a@@b.c", "a@b@c.d", "a b@c.d", "a@b c.d", "a@b.c ", "", "@", "a@", "a@.", "a@..", "x@y.z.",
      "é@exemple.fr", "a@b\t.c", "a\n@b.c",
    ]
    for (const c of cases) expect(looksLikeEmail(c), c).toBe(OLD.test(c))
  })

  it("stays fast on a long domain without a dot", () => {
    const text = "a@" + "a".repeat(200_000)
    const started = performance.now()
    expect(looksLikeEmail(text)).toBe(false)
    expect(performance.now() - started).toBeLessThan(200)
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { escapeHtml } from "@/lib/html-escape"

describe("escapeHtml (#1892)", () => {
  it("escapes what could end a text node or a double-quoted attribute, ampersand first", () => {
    expect(escapeHtml(`<a href="x">Tom & Jerry</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&lt;/a&gt;")
    expect(escapeHtml("&lt;")).toBe("&amp;lt;")
    expect(escapeHtml("Fête de l'été")).toBe("Fête de l'été")
  })

  it("is the only definition: no module keeps its own copy", () => {
    for (const f of ["src/lib/markdown.ts", "src/lib/maintenance.ts", "src/lib/doc-video-references.ts", "src/lib/notifications/templates/shared.ts"]) {
      const src = readFileSync(join(process.cwd(), f), "utf-8")
      expect(src, f).not.toMatch(/(function|const) escapeHtml\b/)
      expect(src, f).toMatch(/import \{ escapeHtml \} from "(@\/lib|\.)\/html-escape"/)
    }
  })
})

describe("pluralNoun (#1892)", () => {
  it("adds s, or x after -eau, from two on", async () => {
    const { pluralNoun } = await import("@/lib/plural")
    expect(pluralNoun(1, "créneau")).toBe("1 créneau")
    expect(pluralNoun(3, "créneau")).toBe("3 créneaux")
    expect(pluralNoun(0, "place")).toBe("0 place")
    expect(pluralNoun(2, "place")).toBe("2 places")
  })
})

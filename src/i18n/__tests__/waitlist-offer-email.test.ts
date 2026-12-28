/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, it, expect, vi } from "vitest"
import { render } from "@/lib/notifications/templates"

afterEach(() => vi.unstubAllEnvs())

describe("the waitlist offer email", () => {
  const OWN = ["Julie", "Fête & Cie", "Bar {x}", "samedi 12 juillet", "09:00–12:30"]
  const email = (locale?: string) => render({ kind: "waitlist_offered", locale, recipient: { email: "a@example.org" }, data: {
    volunteerName: "Julie<b> Martin", eventTitle: "Fête & Cie", shiftLabel: "Bar {x}", shiftDate: "samedi 12 juillet", shiftStart: "09:00", shiftEnd: "12:30",
    confirmUrl: "https://a.example/x", expiresAt: "vendredi 11 juillet à 18:00",
  } })
  it("escapes what people wrote and keeps their braces", () => {
    const { html, text } = email()
    expect(html).toContain("Hello Julie&lt;b&gt; ! 🎉")
    expect(html).toContain("<strong>Bar {x}</strong> lors de <strong>Fête &amp; Cie</strong>")
    expect(text).toContain('pour "Bar {x}" (samedi 12 juillet · 09:00–12:30) !')
  })
  it("ignores a language that is not available", () => {
    vi.stubEnv("I18N_PSEUDO", "")
    expect(email("fr-x-pseudo")).toEqual(email())
  })
  it("has no text outside the catalogue", () => {
    vi.stubEnv("I18N_PSEUDO", "true")
    const { subject, html, text } = email("fr-x-pseudo")
    expect(html).toContain('<html lang="fr-x-pseudo">')
    const { body } = new DOMParser().parseFromString(html, "text/html")
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    const blocks: string[] = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      // A message may hold tags: read the whole block it belongs to.
      if (/\p{L}/u.test(node.textContent ?? "")) blocks.push((node.parentElement?.closest("p,h2,a,div") ?? body).textContent?.trim() ?? "")
    }
    expect(blocks.length).toBeGreaterThan(8)
    // What is left of a line without what people wrote and without the bracketed texts.
    const rest = (b: string) => OWN.reduce((s, o) => s.replaceAll(o, ""), b).replace(/\[[^\]]*\]/g, "")
    const outside = [subject, ...text.split("\n"), ...blocks].filter((b) => /\p{L}/u.test(rest(b)))
    expect(outside).toEqual(["https://a.example/x", "benevol.app"])
  })
})

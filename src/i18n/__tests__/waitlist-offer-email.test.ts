/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, it, expect, vi } from "vitest"
import { render } from "@/lib/notifications/templates"
import { emailTextsOutside } from "../testing"

afterEach(() => vi.unstubAllEnvs())

describe("the waitlist offer email", () => {
  const OWN = ["Julie", "Fête & Cie", "Bar {x}", "samedi 12 juillet", "09:00–12:30", "https://a.example/x"]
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
    const sent = email("fr-x-pseudo")
    expect(sent.html).toContain('<html lang="fr-x-pseudo">')
    expect(emailTextsOutside(sent, OWN)).toEqual(["benevol.app"])
  })
})

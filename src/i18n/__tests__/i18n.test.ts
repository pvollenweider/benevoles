// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, it, expect, vi } from "vitest"
import { createTranslator } from "use-intl/core"
import { parse } from "@formatjs/icu-messageformat-parser"
import { Linter } from "eslint"
import { availableLocales, browserLanguages, frenchLang, isTranslatedPath, pickLocale, resolveLocale } from "../locales"
import { messagesFor } from "../messages"
import { instantParts, shiftHours } from "../format"
import { NO_HARD_CODED_TEXT } from "../converted.mjs"
import { render } from "@/lib/notifications/templates"

afterEach(() => vi.unstubAllEnvs())

describe("the language of a page", () => {
  const ALL = ["fr", "de", "fr-x-pseudo"] as const
  it("is the imposed one, then the chosen one, then the browser's", () => {
    expect(pickLocale({ imposed: "fr", chosen: "de", acceptLanguage: "de" }, ALL)).toBe("fr")
    expect(pickLocale({ chosen: "fr", acceptLanguage: "de-CH,de;q=0.9" }, ALL)).toBe("fr")
    expect(pickLocale({ acceptLanguage: "en-US,en;q=0.9,fr;q=0.7,de;q=0.8" }, ALL)).toBe("de")
    expect(pickLocale({ acceptLanguage: "en-US,en;q=0.9" }, ALL)).toBeNull()
  })
  it("skips a language that is not available at every level", () => {
    expect(pickLocale({ imposed: "it", chosen: "xx", acceptLanguage: "de" }, ALL)).toBe("de")
    expect(pickLocale({ acceptLanguage: "fr-CH" }, ALL)).toBe("fr")
  })
  it("reads odd headers", () => {
    expect(browserLanguages("de;q=0, *;q=0.5, fr;q=0.2, it ;q=0.9, en;q=x")).toEqual(["it", "fr"])
    expect(browserLanguages(null)).toEqual([])
  })
  it("is French whatever is asked, unless the pseudo-language is on", () => {
    vi.stubEnv("I18N_PSEUDO", "")
    expect(availableLocales()).toEqual(["fr"])
    expect(resolveLocale({ chosen: "fr-x-pseudo", acceptLanguage: "de" })).toBe("fr")
    vi.stubEnv("I18N_PSEUDO", "true")
    expect(resolveLocale({ chosen: "fr-x-pseudo" })).toBe("fr-x-pseudo")
  })
  it("changes only on the converted pages", () => {
    expect(isTranslatedPath("/waitlist/abc/confirm")).toBe(true)
    expect(isTranslatedPath("/admin")).toBe(false)
    expect(isTranslatedPath("/waitlist/abc/confirm/x")).toBe(false)
  })
  it("marks French texts only on a page in another language", () => {
    expect(frenchLang("de")).toBe("fr")
    expect(frenchLang("fr")).toBeUndefined()
    expect(frenchLang("fr-x-pseudo")).toBeUndefined()
  })
})

const flat = (o: object, path = ""): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${path}${k}`, v] as [string, string]] : flat(v, `${path}${k}.`)))

/** « l'{x} »: an apostrophe right before a brace or a tag prints it as text. It must be doubled. */
const swallowed = (message: string) => /(^|[^'])'[{<]/.test(message)

describe("the French catalogue", () => {
  const messages = flat(messagesFor("fr"))
  it("holds messages that can be read, none of them empty", () => {
    for (const [key, message] of messages) {
      expect(message.trim(), key).not.toBe("")
      expect(() => parse(message), key).not.toThrow()
    }
  })
  it("has no apostrophe that swallows a placeholder", () => {
    const say = (m: string) => createTranslator({ locale: "fr", messages: { m } })("m", { x: "Escalade" })
    expect(say("l'{x}")).not.toBe("l'Escalade")
    expect(say("l''{x}")).toBe("l'Escalade")
    expect([swallowed("l'{x}"), swallowed("l''{x}")]).toEqual([true, false])
    expect(messages.filter(([, m]) => swallowed(m))).toEqual([])
  })
  it("is marked whole in the pseudo-language", () => {
    expect(flat(messagesFor("fr-x-pseudo"))).toEqual(messages.map(([k, m]) => [k, `[${m}]`]))
  })
})

describe("dates and times in a sentence", () => {
  it("gives the hours and tells a shift that ends the next day", () => {
    expect(shiftHours("10:00", "12:30")).toEqual({ start: "10h", end: "12h30", nextDay: false })
    expect(shiftHours("22:00", "02:00")).toEqual({ start: "22h", end: "2h", nextDay: true })
  })
  it("gives an instant in the organisation's time zone", () => {
    expect(instantParts(new Date("2026-07-04T10:30:00Z"), "Europe/Zurich")).toEqual({ day: "samedi 4 juillet", time: "12:30" })
  })
})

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
    const blocks = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<\/?(strong|span)[^>]*>/g, "").split(/<[^>]+>/)
      .map((b) => b.replace(/&(nbsp|zwnj);/g, "").replace(/&amp;/g, "&").trim())
    // What is left of a line without what people wrote and without the bracketed texts.
    const rest = (b: string) => OWN.reduce((s, o) => s.replaceAll(o, ""), b).replace(/\[[^\]]*\]/g, "")
    const outside = [subject, ...text.split("\n"), ...blocks].filter((b) => /\p{L}/u.test(rest(b)))
    expect(outside).toEqual(["https://a.example/x", "benevol.app"])
  })
})

describe("the lint rule of the converted files", () => {
  const lint = (code: string) => new Linter().verify(code, [{ files: ["**/*.jsx"], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } }, rules: { "no-restricted-syntax": ["error", ...NO_HARD_CODED_TEXT] } }], "a.jsx").length
  it.each(["<p>Date</p>", '<a aria-label="Date" />', 'const a = "Réessaie"', "const a = `${b} à ${c}`", '<p>{"Bonjour"}</p>', '<p>{a ? "Bonjour" : b}</p>', '<p>{a && "Réessaie"}</p>', "<p>{`Bonjour ${a}`}</p>", '<button aria-label={"Fermer"} />', '<a aria-label="Réessaie" />'])("refuses %s", (code) => expect(lint(code)).toBe(1))
  it.each(['<p className="text-sm">{t("date")} · 🎉</p>', '<p className={a ? "mb-3" : "sr-only"}>{t(a ? "submitting" : "submit")}</p>', 'const a = "min-h-11"', "const a = `/my/${b}`"])("accepts %s", (code) => expect(lint(code)).toBe(0))
})

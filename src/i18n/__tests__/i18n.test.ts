// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, it, expect, vi } from "vitest"
import { createTranslator } from "use-intl/core"
import { parse } from "@formatjs/icu-messageformat-parser"
import { existsSync } from "node:fs"
import { ESLint, Linter } from "eslint"
import { availableLocales, browserLanguages, frenchLang, languageArea, pickLocale, resolveLocale } from "../locales"
import { messagesFor } from "../messages"
import { dayInSentence, deadlineParts, instantParts, shiftHours } from "../format"
import organiserForm from "../../../messages/fr/personal/availability-form-organiser.json"
import { NO_HARD_CODED_TEXT, TEXTS_IN_CODE } from "../hard-coded-texts.mjs"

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
  it("is French whatever is asked while the association offers nothing else, unless the pseudo-language is on", () => {
    vi.stubEnv("I18N_PSEUDO", "")
    expect(availableLocales([])).toEqual(["fr"])
    expect(resolveLocale([], { chosen: "fr-x-pseudo", acceptLanguage: "de" })).toBe("fr")
    expect(resolveLocale([], { chosen: "en", acceptLanguage: "en-GB" })).toBe("fr")
    vi.stubEnv("I18N_PSEUDO", "true")
    expect(resolveLocale([], { chosen: "fr-x-pseudo" })).toBe("fr-x-pseudo")
  })
  it("is English where the association offers it, and nothing the code does not know", () => {
    vi.stubEnv("I18N_PSEUDO", "")
    expect(availableLocales(["en", "xx"])).toEqual(["fr", "en"])
    expect(resolveLocale(["en"], { acceptLanguage: "en-GB,en;q=0.9" })).toBe("en")
    expect(resolveLocale(["en"], { chosen: "fr", acceptLanguage: "en-GB" })).toBe("fr")
    expect(resolveLocale(["en"], { acceptLanguage: "de-CH" })).toBe("fr")
  })
  it("belongs to the organisers' screens and to the pages of the people who sign up, never to the site nor the operator", () => {
    for (const path of ["/admin", "/admin/events/1", "/api/admin/events"]) expect(languageArea(path, false), path).toBe("organisers")
    for (const path of ["/waitlist/abc/confirm", "/confirmation/abc", "/my/abc", "/api/public/registrations"]) expect(languageArea(path, false), path).toBe("volunteers")
    for (const path of ["/", "/fete", "/fete/success"]) expect(languageArea(path, true), path).toBe("volunteers")
    for (const path of ["/", "/doc/admin", "/administration", "/super-admin", "/api/super-admin/x", "/confirmation"]) expect(languageArea(path, false), path).toBeNull()
    expect(languageArea("/super-admin", true)).toBeNull()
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
  // The texts moved earlier keep the spaces they had.
  it("keeps « : ; ? ! » and French quotes on the line of their word, on the availability page", () => {
    const loose = (m: string) => /[ \t\n][:;?!]|« | »/.test(m)
    expect([loose("Lien : x"), loose("« x"), loose("Lien\u00a0: x")]).toEqual([true, true, false])
    expect([messagesFor("fr").availability, messagesFor("fr").availabilityForm, organiserForm].flatMap((zone) => flat(zone)).filter(([, m]) => loose(m))).toEqual([])
  })
  it("gives the organisers' form a « vous » text wherever the person's says « tu », with the same values", () => {
    const person = new Map(flat(messagesFor("fr").availabilityForm))
    const organiser = new Map(flat(organiserForm))
    const values = (m: string) => [...m.matchAll(/\{(\w+)/g)].map((v) => v[1]).sort()
    for (const [key, message] of organiser) expect(values(message), key).toEqual(values(person.get(key) ?? ""))
    const tu = /(^|[^\p{L}])(tu|ton|ta|tes|toi|je|indique|choisis|vérifie|réessaie|appuie)(?!\p{L})/iu
    expect([...person].filter(([key, m]) => tu.test(organiser.get(key) ?? m))).toEqual([])
    expect([...person].filter(([, m]) => tu.test(m)).map(([key]) => key).sort()).toEqual([...organiser.keys()].sort())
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
  it("names a civil date and a deadline", () => {
    expect(dayInSentence("2099-07-11")).toBe("samedi 11 juillet")
    expect(deadlineParts(new Date("2099-07-01T21:59:00Z"), "Europe/Zurich")).toEqual({ day: "mercredi 1er juillet", time: "23h59" })
    expect(deadlineParts(new Date("2099-07-01T22:00:00Z"), "Europe/Zurich")).toEqual({ day: "jeudi 2 juillet", time: "0h" })
  })
  it("gives an instant in the organisation's time zone", () => {
    expect(instantParts(new Date("2026-07-04T10:30:00Z"), "Europe/Zurich")).toEqual({ day: "samedi 4 juillet", time: "12:30" })
  })
})

describe("the lint rule against texts written in the code", () => {
  const lint = (code: string) => new Linter().verify(code, [{ files: ["**/*.jsx"], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } }, rules: { "no-restricted-syntax": ["error", ...NO_HARD_CODED_TEXT] } }], "a.jsx").length
  it.each(["<p>Date</p>", '<a aria-label="Date" />', 'const a = "Réessaie"', "const a = `${b} à ${c}`", '<p>{"Bonjour"}</p>', '<p>{a ? "Bonjour" : b}</p>', '<p>{a && "Réessaie"}</p>', "<p>{`Bonjour ${a}`}</p>", '<button aria-label={"Fermer"} />', '<a aria-label="Réessaie" />'])("refuses %s", (code) => expect(lint(code)).toBe(1))
  it.each(['<p className="text-sm">{t("date")} · 🎉</p>', '<p className={a ? "mb-3" : "sr-only"}>{t(a ? "submitting" : "submit")}</p>', 'const a = "min-h-11"', "const a = `/my/${b}`"])("accepts %s", (code) => expect(lint(code)).toBe(0))

  const ofProject = new ESLint({ ruleFilter: ({ ruleId }) => ruleId === "no-restricted-syntax" })
  const texts = (r: ESLint.LintResult) => r.messages.filter((m) => m.ruleId === "no-restricted-syntax").length
  it("covers a new file wherever it is, tests aside", async () => {
    const count = async (filePath: string) => texts((await ofProject.lintText('export const a = "Réessaie"\n', { filePath }))[0])
    for (const file of ["src/components/public/New.tsx", "src/lib/new.ts", "src/app/api/new/[id]/route.ts"]) expect(await count(file), file).toBe(1)
    expect(await count("src/lib/__tests__/new.test.ts")).toBe(0)
    expect(await count("src/app/api/admin/events/[id]/export/pdf/route.ts")).toBe(0)
  }, 60_000)
  it("excepts only files that still hold a text, each once: one whose texts have moved leaves the list", async () => {
    const listed = Object.values(TEXTS_IN_CODE).flat()
    expect(listed.filter((file, i) => listed.indexOf(file) !== i)).toEqual([])
    expect(listed.filter((file) => !existsSync(file)), "gone").toEqual([])
    const everywhere = new ESLint({ overrideConfig: [{ files: ["src/**/*.ts", "src/**/*.tsx"], rules: { "no-restricted-syntax": ["error", ...NO_HARD_CODED_TEXT] } }], ruleFilter: ({ ruleId }) => ruleId === "no-restricted-syntax" })
    const results = await everywhere.lintFiles(listed)
    expect(results.length).toBe(listed.length)
    expect(results.filter((r) => texts(r) === 0).map((r) => r.filePath), "converted: remove from TEXTS_IN_CODE").toEqual([])
  }, 60_000)
})

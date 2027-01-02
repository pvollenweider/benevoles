// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser"
import { OFFERED_LANGUAGES, type InEachLanguage } from "../locales"
import { activityChanges, catalogues, messagesFor } from "../messages"
import { operatorViews } from "../domains/operator"
import conventionFr from "../ready-made/fr/convention.json"
import eventsFr from "../ready-made/fr/event-templates.json"
import libraryFr from "../ready-made/fr/message-library.json"

/** Every language but French is held to the same rules, key for key and value for value (#1981). */

const flat = (o: object, path = ""): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${path}${k}`, v] as [string, string]] : flat(v as object, `${path}${k}.`)))
const ofOperator = (key: string) => key.split(".")[0] in operatorViews
const translated = (o: object) => flat(o).filter(([key]) => !ofOperator(key))

/** The names of the values and of the tags of a sentence. */
const values = (elements: MessageFormatElement[]): string[] => elements.flatMap((e) => {
  if (e.type === TYPE.literal || e.type === TYPE.pound) return []
  if (e.type === TYPE.tag) return [`<${e.value}>`, ...values(e.children)]
  if (e.type === TYPE.select || e.type === TYPE.plural) return [e.value, ...Object.values(e.options).flatMap((o) => values(o.value))]
  return [e.value]
})
const names = (message: string) => [...new Set(values(parse(message)))].toSorted()
/** The choices a sentence makes, by value: the code sends « benevole » or « membre » in any language. */
const choices = (elements: MessageFormatElement[]): string[] => elements.flatMap((e) => {
  if (e.type === TYPE.select) return [...Object.keys(e.options).map((o) => `${e.value}=${o}`), ...Object.values(e.options).flatMap((o) => choices(o.value))]
  if (e.type === TYPE.plural) return Object.values(e.options).flatMap((o) => choices(o.value))
  return e.type === TYPE.tag ? choices(e.children) : []
})

/** The words of a sentence, without its values and choices. */
const written = (elements: MessageFormatElement[]): string => elements.map((e) => {
  if (e.type === TYPE.literal) return e.value
  if (e.type === TYPE.tag) return written(e.children)
  return e.type === TYPE.select || e.type === TYPE.plural ? Object.values(e.options).map((o) => written(o.value)).join(" ") : " "
}).join(" ")

/** Values of French alone: agreements and elisions. Another language may leave them out. */
const FRENCH_ONLY = /^(word|elides)$/

/** What shows that a French word was left in a language: nothing of the kind exists in it. */
const LEFT_OVER: Omit<InEachLanguage<readonly RegExp[]>, "fr"> = {
  en: [/[àâçèêîôûùœ«»]|(?<!caf)é|[\s\u00a0\u202f][:;?!](?!\w)/u, /(?<!\p{L})(le|la|les|des|une|vous|votre|est|pour|avec|dans|bénévole|créneau)(?!\p{L})/iu],
}
/** Names of people and places that keep their accents. */
const NAMES = /Léa|Zoé|Village Fête/g

const kinds = OFFERED_LANGUAGES.flatMap((language) => [
  [language, "volunteering", catalogues[language].texts, messagesFor("fr")] as const,
  [language, "an activity", catalogues[language].activityChanges, activityChanges] as const,
])

describe.each(kinds)("the catalogue in « %s », %s", (language, kind, own, fr) => {
  const french = new Map(translated(fr))
  const texts = translated(own)

  it("holds the keys of the French one, no more and no less", () => {
    // What an activity changes is the words « bénévole », « poste »…: each language changes its own.
    if (kind === "volunteering") expect(texts.map(([key]) => key).toSorted()).toEqual([...french.keys()].toSorted())
    else {
      const all = new Set(flat(messagesFor("fr")).map(([key]) => key))
      expect(texts.map(([key]) => key).filter((key) => !all.has(key))).toEqual([])
    }
  })

  it("can be read, none empty, no apostrophe that swallows a value", () => {
    for (const [key, text] of texts) {
      expect(text.trim(), key).not.toBe("")
      expect(() => parse(text), key).not.toThrow()
      expect(text, key).not.toMatch(/(^|[^'])'[{<]/)
    }
  })

  it("says the same values and tags as the French sentence", () => {
    const usual = new Map(flat(messagesFor("fr")))
    const wrong = texts.flatMap(([key, text]) => {
      const source = names(french.get(key) ?? usual.get(key)!)
      const own = names(text)
      const unknown = own.filter((n) => !source.includes(n))
      const missing = source.filter((n) => !own.includes(n) && !FRENCH_ONLY.test(n))
      return unknown.length + missing.length > 0 ? [`${key}: unknown ${unknown.join(",") || "-"}, missing ${missing.join(",") || "-"}`] : []
    })
    expect(wrong).toEqual([])
  })

  it("knows every choice it makes: an option of the French sentence, or « other »", () => {
    const usual = new Map(flat(messagesFor("fr")))
    const wrong = texts.filter(([key, text]) => {
      const source = new Set([...choices(parse(french.get(key) ?? usual.get(key)!)), ...choices(parse(usual.get(key)!))])
      return choices(parse(text)).some((c) => !c.endsWith("=other") && !source.has(c))
    }).map(([key]) => key)
    expect(wrong).toEqual([])
  })

  it("has no French left", () => {
    const words = (text: string) => text.replace(/\{\w+[,}]/g, "x").replace(NAMES, "x")
    for (const sign of LEFT_OVER[language]) expect(texts.filter(([, text]) => sign.test(words(text))).map(([key, text]) => `${key}: ${text}`)).toEqual([])
  })

  it("has no sentence copied from another language", () => {
    const sentences = (o: object) => new Set(translated(o).map(([, text]) => text).filter((text) => (written(parse(text)).match(/\p{L}{2,}/gu) ?? []).length >= 4))
    const others = [fr, ...OFFERED_LANGUAGES.filter((l) => l !== language).map((l) => catalogues[l][kind === "volunteering" ? "texts" : "activityChanges"])].map(sentences)
    expect(texts.filter(([, text]) => others.some((o) => o.has(text))).map(([key]) => key)).toEqual([])
  })
})

describe.each(OFFERED_LANGUAGES)("the ready-made content in « %s »", (language) => {
  const own = (name: string) => JSON.parse(fs.readFileSync(path.join("src/i18n/ready-made", language, `${name}.json`), "utf-8"))
  const library = own("message-library")
  const sorted = (o: object) => flat(o).map(([key]) => key).toSorted()
  const variables = (text: string) => [...text.matchAll(/\{[^}]+\}/g)].length
  const toFill = (text: string) => [...text.matchAll(/\[[^\]]+\]/g)].length

  it("holds the entries of the French one", () => {
    expect(sorted(own("convention"))).toEqual(sorted(conventionFr))
    expect(sorted(own("event-templates"))).toEqual(sorted(eventsFr))
    expect(sorted(library.templates)).toEqual(sorted(libraryFr.templates))
  })

  it("leaves as many values and blanks in each message", () => {
    const french = new Map(flat(libraryFr.templates))
    for (const [key, text] of flat(library.templates)) {
      expect(variables(text), key).toBe(variables(french.get(key)!))
      expect(toFill(text), key).toBe(toFill(french.get(key)!))
    }
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser"
import * as english from "../english"
import { activityChanges, messagesFor } from "../messages"
import { operatorViews } from "../domains/operator"
import conventionEn from "../ready-made/en/convention.json"
import conventionFr from "../ready-made/fr/convention.json"
import eventsEn from "../ready-made/en/event-templates.json"
import eventsFr from "../ready-made/fr/event-templates.json"
import libraryEn from "../ready-made/en/message-library.json"
import libraryFr from "../ready-made/fr/message-library.json"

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

/**
 * Values a sentence does without in the other language: agreements of gender, elisions and the words
 * that English chooses elsewhere. Each is given by the code in both languages.
 */
const FRENCH_ONLY = /^(word|elides)$/

describe.each([["volunteering", english.texts, messagesFor("fr")], ["an activity", english.activityChanges, activityChanges]] as const)("the English catalogue, %s", (_name, en, fr) => {
  const french = new Map(translated(fr))
  const texts = translated(en)

  it("holds the keys of the French one, no more and no less", () => {
    // What an activity changes is the words « bénévole », « poste »…: English changes its own.
    if (_name === "volunteering") expect(texts.map(([key]) => key).toSorted()).toEqual([...french.keys()].toSorted())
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

  it("has no French left: no accented word, French quote nor space before a colon", () => {
    const words = (text: string) => text.replace(/\{\w+[,}]/g, "x").replace(/Léa|Zoé|Village Fête/g, "x")
    expect(texts.filter(([, text]) => /[àâçèêîôûùœ«»]|(?<!caf)é|[\s\u00a0\u202f][:;?!](?!\w)/u.test(words(text))).map(([key, text]) => `${key}: ${text}`)).toEqual([])
    expect(texts.filter(([, text]) => /(?<!\p{L})(le|la|les|des|une|vous|votre|est|pour|avec|dans|bénévole|créneau)(?!\p{L})/iu.test(words(text))).map(([key, text]) => `${key}: ${text}`)).toEqual([])
  })
})

describe("the ready-made content in English", () => {
  const sorted = (o: object) => flat(o).map(([key]) => key).toSorted()
  const variables = (text: string) => [...text.matchAll(/\{[^}]+\}/g)].length
  const toFill = (text: string) => [...text.matchAll(/\[[^\]]+\]/g)].length

  it("holds the entries of the French one", () => {
    expect(sorted(conventionEn)).toEqual(sorted(conventionFr))
    expect(sorted(eventsEn)).toEqual(sorted(eventsFr))
    expect(sorted(libraryEn.templates)).toEqual(sorted(libraryFr.templates))
  })

  it("leaves as many values and blanks in each message", () => {
    const french = new Map(flat(libraryFr.templates))
    for (const [key, text] of flat(libraryEn.templates)) {
      expect(variables(text), key).toBe(variables(french.get(key)!))
      expect(toFill(text), key).toBe(toFill(french.get(key)!))
    }
  })
})

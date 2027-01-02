import { existsSync } from "node:fs"
import { afterEach, describe, expect, it } from "vitest"
import { volunteerManifestPath } from "@/lib/volunteer-manifest"
import { readerTexts } from "../current"
import { LANGUAGES, LANGUAGE_NAMES, OFFERED_LANGUAGES, isLanguage, isLocale, languageOf, sameInEachLanguage } from "../locales"
import { publishedLanguages } from "../offered-languages"
import { englishSiteOpen, isPublished, keepPublishedLanguages } from "../published-languages"

afterEach(() => keepPublishedLanguages([]))

// The list of languages (#1981): one place, and everything else follows it.
describe("the languages of the application", () => {
  it("has French first, which is not one to publish", () => {
    expect(LANGUAGES[0]).toBe("fr")
    expect(OFFERED_LANGUAGES).toEqual(LANGUAGES.slice(1))
  })

  it("knows a regional tag and the pseudo-language by their language, and reads French for an unknown one", () => {
    expect(["fr", "fr-x-pseudo", "fr-CH", "en", "en-GB", "xx", ""].map(languageOf)).toEqual(["fr", "fr", "fr", "en", "en", "fr", "fr"])
    expect([isLanguage("en"), isLanguage("fr-x-pseudo"), isLocale("fr-x-pseudo"), isLocale("xx"), isLanguage(null)]).toEqual([true, false, true, false, false])
  })

  it("gives each language its own text, or the same one to all", () => {
    for (const l of LANGUAGES) {
      expect(readerTexts(LANGUAGE_NAMES, l)).toBe(LANGUAGE_NAMES[l])
      expect(readerTexts(sameInEachLanguage("mot"), l)).toBe("mot")
    }
  })

  it("has an address of the personal page's manifest for each, and the route behind it", () => {
    expect(new Set(LANGUAGES.map(volunteerManifestPath)).size).toBe(LANGUAGES.length)
    for (const l of LANGUAGES) expect(existsSync(`src/app${volunteerManifestPath(l)}/route.ts`), l).toBe(true)
  })
})

describe("the published languages", () => {
  it("are none until the operator publishes one, but those an association already took", () => {
    expect(publishedLanguages([])).toEqual([])
    expect(publishedLanguages(["en"])).toEqual(["en"])
    expect(publishedLanguages(["xx"])).toEqual([])
  })

  it("are published one by one, and the public site only with English", () => {
    keepPublishedLanguages(["xx"])
    expect([isPublished("xx"), englishSiteOpen(), publishedLanguages([])]).toEqual([true, false, []])
    keepPublishedLanguages(["en"])
    expect([englishSiteOpen(), publishedLanguages([])]).toEqual([true, ["en"]])
  })
})

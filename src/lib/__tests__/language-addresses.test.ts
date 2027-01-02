// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"
import { LANGUAGE_HEADER, LANGUAGES_HEADER, PLAIN_LANGUAGE_HEADER } from "@/i18n/locales"
import { addressIn, languageAlternates, pageAddresses } from "../language-addresses"

const found = vi.hoisted(() => ({ headers: {} as Record<string, string> }))
vi.mock("next/headers", () => ({ headers: async () => new Headers(found.headers) }))

const url = "https://a.benevol.app/fete"
const all = { fr: url, en: `${url}?lang=en`, "x-default": url }

describe("the addresses of a page in each language (#1981)", () => {
  it("keeps the plain one for the page's own language", () => {
    expect([addressIn(url, "fr", "fr"), addressIn(url, "en", "fr"), addressIn("https://a.benevol.app/", "en", "fr")]).toEqual([url, `${url}?lang=en`, "https://a.benevol.app/?lang=en"])
    expect(languageAlternates(url, ["fr", "en"], "en")).toEqual({ fr: `${url}?lang=fr`, en: url, "x-default": url })
  })
  it("says nothing of a single language, nor of the tests' own", () => {
    expect(languageAlternates(url, ["fr"], "fr")).toBeUndefined()
    expect(languageAlternates(url, ["fr", "fr-x-pseudo"], "fr")).toBeUndefined()
  })
  it("names the page by its own language, and the same set on both", async () => {
    const page = (language: string) => { found.headers = { [LANGUAGES_HEADER]: "fr,en", [LANGUAGE_HEADER]: language, [PLAIN_LANGUAGE_HEADER]: "fr" }; return pageAddresses(url) }
    expect(await page("fr")).toEqual({ canonicalUrl: url, languages: all })
    expect(await page("en")).toEqual({ canonicalUrl: `${url}?lang=en`, languages: all })
  })
  it("is the plain address alone in one language, or in another site's frame", async () => {
    found.headers = {}
    expect(await pageAddresses(url)).toEqual({ canonicalUrl: url })
    found.headers = { [LANGUAGES_HEADER]: "en", [LANGUAGE_HEADER]: "en", [PLAIN_LANGUAGE_HEADER]: "fr" }
    expect(await pageAddresses(url)).toEqual({ canonicalUrl: url })
  })
})

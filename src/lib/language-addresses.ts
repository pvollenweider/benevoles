// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { headers } from "next/headers"
import { LANGUAGE_NAMES } from "@/i18n/language-choice"
import { DEFAULT_LOCALE, LANGUAGE_HEADER, LANGUAGE_PARAM, LANGUAGES_HEADER, PLAIN_LANGUAGE_HEADER } from "@/i18n/locales"

/**
 * The addresses of an association's public page in each of its languages (#1981), for search engines
 * and shared links. The plain address opens in the event's language, else the association's; the
 * others are the same address with `?lang=`. Each one names itself (canonical) and all of them
 * (hreflang), the plain one being the one for everybody else (x-default).
 */
export type PageAddresses = { canonicalUrl: string; languages?: Record<string, string> }

export function addressIn(url: string, language: string, plain: string): string {
  if (language === plain) return url
  const address = new URL(url)
  address.searchParams.set(LANGUAGE_PARAM, language)
  return address.toString()
}

/** hreflang → address, or undefined for a page in one language. The tests' own language has no address. */
export function languageAlternates(url: string, languages: readonly string[], plain: string): Record<string, string> | undefined {
  const named = languages.filter((l) => Object.hasOwn(LANGUAGE_NAMES, l))
  if (named.length < 2) return undefined
  return { ...Object.fromEntries(named.map((l) => [l, addressIn(url, l, plain)])), "x-default": url }
}

/** The addresses of the page being answered, from what the proxy found for it (src/i18n/page-languages.ts). */
export async function pageAddresses(url: string): Promise<PageAddresses> {
  const h = await headers()
  const plain = h.get(PLAIN_LANGUAGE_HEADER) ?? DEFAULT_LOCALE
  const languages = languageAlternates(url, (h.get(LANGUAGES_HEADER) ?? plain).split(","), plain)
  return { canonicalUrl: languages ? addressIn(url, h.get(LANGUAGE_HEADER) ?? plain, plain) : url, ...(languages && { languages }) }
}

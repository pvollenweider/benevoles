// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { ENGLISH } from "./locales"

/**
 * The public site in English (#1981): each page that exists in both languages, its French address
 * and its English one, under `/en`. The French addresses never change. A page that is not here exists
 * in French only, and a link to it from an English page leads to the French one. The documentation's
 * own pages (`/doc/<slug>`) are not listed: their English file names the French one it translates
 * (src/lib/doc-units.ts). Pure, no imports of the site: the proxy and the browser read it.
 */
export const ENGLISH_ROOT = "/en"

export const SITE_PATHS: Readonly<Record<string, string>> = {
  "/": "/en",
  "/fonctionnalites": "/en/features",
  "/tarifs": "/en/pricing",
  "/inscription": "/en/request-a-space",
  "/accessibilite": "/en/accessibility",
  "/legal/privacy": "/en/legal/privacy",
  "/legal/terms": "/en/legal/terms",
  "/legal/sous-traitance": "/en/legal/data-processing",
  "/legal/sous-traitants": "/en/legal/sub-processors",
}

const FRENCH_OF: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(SITE_PATHS).map(([french, english]) => [english, french]))

/** Whether an address belongs to the English site: `/en` or below, never a longer word (`/entraide`). */
export const isEnglishSitePath = (pathname: string): boolean => pathname === ENGLISH_ROOT || pathname.startsWith(`${ENGLISH_ROOT}/`)

/** Pairs of addresses that are not in the list above: the documentation's pages, French to English. */
export type PathPairs = Readonly<Record<string, string>>

/** The English address of a French page, or null when it exists in French only. */
export const englishPathOf = (french: string, units: PathPairs = {}): string | null => SITE_PATHS[french] ?? units[french] ?? null

/** The French address of an English page, or null. */
export function frenchPathOf(english: string, units: PathPairs = {}): string | null {
  return FRENCH_OF[english] ?? Object.entries(units).find(([, path]) => path === english)?.[0] ?? null
}

/** A link of the site, written with its French address: to the English page on an English page, when there is one. */
export function siteHref(href: string, locale: string, units: PathPairs = {}): string {
  if (locale !== ENGLISH || !href.startsWith("/")) return href
  const cut = href.search(/[?#]/)
  const path = cut === -1 ? href : href.slice(0, cut)
  const english = englishPathOf(path, units)
  return english ? `${english}${cut === -1 ? "" : href.slice(cut)}` : href
}

/**
 * Where « English » or « Français » leads from a page: the same page in the other language; from a
 * page in French only, the English index of the documentation or the English home, never an error.
 */
export function otherLanguageHref(pathname: string, units: PathPairs = {}): string {
  if (isEnglishSitePath(pathname)) return frenchPathOf(pathname, units) ?? "/"
  return englishPathOf(pathname, units) ?? (pathname.startsWith("/doc/") ? SITE_PATHS["/doc"] : undefined) ?? ENGLISH_ROOT
}

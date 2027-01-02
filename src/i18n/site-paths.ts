// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { ENGLISH_GUIDES, ENGLISH_GUIDE_SECTIONS } from "./guide-paths"
import { DEFAULT_LOCALE, ENGLISH, languageOf } from "./locales"

/**
 * The public site in English (#1981): each page that exists in both languages, its French address
 * and its English one, under `/en`. The French addresses never change. A page that is not here exists
 * in French only, and a link to it from an English page leads to the French one. The guides
 * (`/doc/<slug>`) come from their own list (src/i18n/guide-paths.ts), and the videos keep the same
 * address in both languages. Pure, no imports of the site: the proxy and the browser read it.
 */
export const ENGLISH_ROOT = "/en"

/** The public site, the guides and the videos are in French and in English: every other language of the application reads the English ones. */
export const siteLanguage = (locale: string): typeof DEFAULT_LOCALE | typeof ENGLISH => (languageOf(locale) === DEFAULT_LOCALE ? DEFAULT_LOCALE : ENGLISH)

export const SITE_PATHS: Readonly<Record<string, string>> = {
  "/": "/en",
  "/fonctionnalites": "/en/features",
  "/tarifs": "/en/pricing",
  "/inscription": "/en/request-a-space",
  "/doc": "/en/doc",
  "/doc/benevole": "/en/doc/volunteers",
  "/doc/admin": "/en/doc/organisers",
  "/accessibilite": "/en/accessibility",
  "/legal/privacy": "/en/legal/privacy",
  "/legal/terms": "/en/legal/terms",
  "/legal/sous-traitance": "/en/legal/data-processing",
  "/legal/sous-traitants": "/en/legal/sub-processors",
}

/** The same for each guide: `/doc/rappels`, `/en/doc/reminders`. */
export const GUIDE_PATHS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(ENGLISH_GUIDES).map(([french, english]) => [`/doc/${french}`, `${SITE_PATHS["/doc"]}/${english}`]))

const ENGLISH_OF: Readonly<Record<string, string>> = { ...SITE_PATHS, ...GUIDE_PATHS }
const FRENCH_OF: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(ENGLISH_OF).map(([french, english]) => [english, french]))
const named = (paths: Readonly<Record<string, string>>, path: string): string | null => (Object.hasOwn(paths, path) ? paths[path] : null)

/** The video library and the page of a video, by its stable id: `/videos/EVENT_CREATE_BLANK`, the same under `/en`. */
const VIDEO_PATH = /^\/videos(?:\/[A-Z][A-Z0-9_]+)?$/

/** Whether an address belongs to the English site: `/en` or below, never a longer word (`/entraide`). */
export const isEnglishSitePath = (pathname: string): boolean => pathname === ENGLISH_ROOT || pathname.startsWith(`${ENGLISH_ROOT}/`)

/** The English address of a French page, or null when it exists in French only. */
export const englishPathOf = (french: string): string | null => named(ENGLISH_OF, french) ?? (VIDEO_PATH.test(french) ? `${ENGLISH_ROOT}${french}` : null)

/** The French address of an English page, or null. */
export function frenchPathOf(english: string): string | null {
  const french = english.slice(ENGLISH_ROOT.length)
  return named(FRENCH_OF, english) ?? (isEnglishSitePath(english) && VIDEO_PATH.test(french) ? french : null)
}

/**
 * A link of the site, written with its French address: to the English page on an English page, when
 * there is one. The anchor of a guide follows; one that has no English name leads to the top.
 */
export function siteHref(href: string, locale: string): string {
  if (siteLanguage(locale) !== ENGLISH || !href.startsWith("/")) return href
  const cut = href.search(/[?#]/)
  const path = cut === -1 ? href : href.slice(0, cut)
  const english = englishPathOf(path)
  if (!english) return href
  const rest = cut === -1 ? "" : href.slice(cut)
  if (!(path in GUIDE_PATHS) || !rest.startsWith("#")) return `${english}${rest}`
  const section = named(ENGLISH_GUIDE_SECTIONS, `${path.slice("/doc/".length)}${rest}`)
  return section ? `${english}#${section}` : english
}

/**
 * Where « English » or « Français » leads from a page: the same page in the other language; from a
 * page in French only, the English index of the documentation or the English home, never an error.
 */
export function otherLanguageHref(pathname: string): string {
  if (isEnglishSitePath(pathname)) return frenchPathOf(pathname) ?? "/"
  return englishPathOf(pathname) ?? (pathname.startsWith("/doc/") ? SITE_PATHS["/doc"] : ENGLISH_ROOT)
}

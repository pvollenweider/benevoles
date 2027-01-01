// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Which language a page is shown in (#648). Pure: read by the request configuration and its tests.
 *
 * Order: the language the organisation imposes, the person's own choice, the one known from the event
 * or from their personal link, the browser's languages in their order of preference, the
 * association's default, French. A language that is not available is skipped at every level.
 */
export const DEFAULT_LOCALE = "fr"
export const ENGLISH = "en"

/** Marks every catalogue text, so that a text left out of the catalogue stands out. Tests only. */
export const PSEUDO_LOCALE = "fr-x-pseudo"
export type AppLocale = typeof DEFAULT_LOCALE | typeof ENGLISH | typeof PSEUDO_LOCALE
export const isLocale = (tag: unknown): tag is AppLocale => tag === DEFAULT_LOCALE || tag === ENGLISH || tag === PSEUDO_LOCALE

/** The language of the page or the route, set by the proxy for the whole request; never the client's value. */
export const LANGUAGE_HEADER = "x-language"
/** The languages of the page, « fr,en », set by the proxy too: what the language switch offers. */
export const LANGUAGES_HEADER = "x-languages"
/** Set by the proxy when the page is not in the browser's language: the choice is then shown above it. */
export const LANGUAGE_OFFER_HEADER = "x-language-offer"
/** The language of the page a request comes from, sent by the forms whose address names no event. */
export const PAGE_LANGUAGE_HEADER = "x-page-language"
/** The person's own choice, kept for a year; « auto » goes back to the browser's. */
export const LOCALE_COOKIE = "locale"

/** The languages an association can offer besides French, while it tries them (beta capability « languages »). */
export const OFFERED_LANGUAGES = [ENGLISH] as const

/** The organisers' screens and routes. The operator's (/super-admin) stay in French. */
const ORGANISER_PATH = /^\/(api\/)?admin(\/|$)/
const OPERATOR_PATH = /^\/(api\/)?super-admin(\/|$)/

/** Pages opened from a personal link or an email, on any host, and the API that answers them. */
const PERSONAL_PATH = /^\/(confirmation|disponibilites|leader|mes-inscriptions|my|ne-peux-pas|passation|remplacement|waitlist|api\/public)\//

/**
 * Whose page it is: the organisers', those of the people who sign up, or null for the public site,
 * whose address says the language, and the operator's screens. `onOrganisationHost`: an address of an association, where every other page is an event
 * or the list of its events.
 */
export function languageArea(pathname: string, onOrganisationHost: boolean): "organisers" | "volunteers" | null {
  if (OPERATOR_PATH.test(pathname)) return null
  if (ORGANISER_PATH.test(pathname)) return "organisers"
  return onOrganisationHost || PERSONAL_PATH.test(pathname) ? "volunteers" : null
}

/**
 * The languages of a page: French, those the association offers, and the pseudo-language of the E2E
 * tests where I18N_PSEUDO is « true ».
 */
export function availableLocales(offered: readonly string[], pseudo: string | undefined = process.env.I18N_PSEUDO): AppLocale[] {
  return [DEFAULT_LOCALE, ...OFFERED_LANGUAGES.filter((l) => offered.includes(l)), ...(pseudo === "true" ? [PSEUDO_LOCALE] as const : [])]
}

/** « de-CH,de;q=0.9,en;q=0.8 » as tags, preferred first; q=0 means « not this one ». */
export function browserLanguages(header: string | null | undefined): string[] {
  return (header ?? "")
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";")
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="))
      const weight = q ? Number(q.slice(2)) : 1
      return { tag: tag.trim(), weight: Number.isFinite(weight) ? weight : 0, i }
    })
    .filter((l) => l.tag && l.tag !== "*" && l.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i)
    .map((l) => l.tag)
}

/** « de-CH » finds « de ». The pseudo-language only answers to its exact name. */
function match<L extends string>(tag: string | null | undefined, available: readonly L[]): L | undefined {
  if (!tag) return undefined
  const wanted = tag.toLowerCase()
  return available.find((l) => l === wanted) ?? available.find((l) => l === wanted.split("-")[0])
}

/** The first available language, in the order above, or null. */
export function pickLocale<L extends string>(
  from: { imposed?: string | null; chosen?: string | null; known?: string | null; acceptLanguage?: string | null; fallback?: string | null },
  available: readonly L[],
): L | null {
  for (const tag of [from.imposed, from.chosen, from.known, ...browserLanguages(from.acceptLanguage), from.fallback]) {
    const found = match(tag, available)
    if (found) return found
  }
  return null
}

export const resolveLocale = (offered: readonly string[], from: Parameters<typeof pickLocale>[0]): AppLocale => pickLocale(from, availableLocales(offered)) ?? DEFAULT_LOCALE

/** `lang` for a text in French on a page in `pageLocale`; undefined when it adds nothing. */
export const frenchLang = (pageLocale: string): "fr" | undefined => (pageLocale.split("-")[0] === "fr" ? undefined : "fr")

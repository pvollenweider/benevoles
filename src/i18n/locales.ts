// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Which language a page is shown in (#648). Pure: read by the request configuration and its tests.
 *
 * Order: the language of the page a form was sent from, the person's own choice, the one of the
 * address, the one known from their personal link or from the event, the browser's languages in
 * their order of preference (organisers only), the association's default, French. A language that is
 * not available is skipped at every level.
 */
export const DEFAULT_LOCALE = "fr"
export const ENGLISH = "en"

/** Marks every catalogue text, so that a text left out of the catalogue stands out. Tests only. */
export const PSEUDO_LOCALE = "fr-x-pseudo"

/**
 * The languages of the application, French first. A language is added here once its texts are
 * written: TypeScript then names every place that lacks them (docs/ajouter-une-langue.md).
 */
export const LANGUAGES = [DEFAULT_LOCALE, ENGLISH] as const
export type Language = (typeof LANGUAGES)[number]
export type AppLocale = Language | typeof PSEUDO_LOCALE
/** Something written in each language: leaving one out is a type error. */
export type InEachLanguage<T> = Readonly<Record<Language, T>>

/** One text for every language: the words kept in French whatever the reader's language. */
export const sameInEachLanguage = <T>(text: T) => Object.fromEntries(LANGUAGES.map((l) => [l, text])) as InEachLanguage<T>

export const isLanguage = (tag: unknown): tag is Language => LANGUAGES.some((l) => l === tag)
export const isLocale = (tag: unknown): tag is AppLocale => isLanguage(tag) || tag === PSEUDO_LOCALE
/** « fr » for the pseudo-language and for « fr-CH », « en » for « en-GB »; French for an unknown one. */
export const languageOf = (locale: string): Language => {
  const language = locale.split("-")[0]
  return isLanguage(language) ? language : DEFAULT_LOCALE
}

/** Each language in its own name, so that whoever reads it finds it from any page. */
export const LANGUAGE_NAMES: InEachLanguage<string> = { fr: "Français", en: "English" }

export const languageName = (locale: string): string => LANGUAGE_NAMES[languageOf(locale)]

/** The language of the page or the route, set by the proxy for the whole request; never the client's value. */
export const LANGUAGE_HEADER = "x-language"
/** The languages of the page, « fr,en », set by the proxy too: what the language switch offers. */
export const LANGUAGES_HEADER = "x-languages"
/** Set by the proxy on a volunteers' page that exists in several languages: the switch is then shown at its top. */
export const LANGUAGE_SWITCH_HEADER = "x-language-switch"
/** The language a volunteers' page opens in at its plain address; the others are at `?lang=`. */
export const PLAIN_LANGUAGE_HEADER = "x-plain-language"
/** `?lang=en`, on an association's public page: the address of that language, for search engines and shared links. */
export const LANGUAGE_PARAM = "lang"
/** The language of the page a request comes from, sent by the forms whose address names no event. */
export const PAGE_LANGUAGE_HEADER = "x-page-language"
/** The person's own choice, kept for a year; « auto » goes back to the browser's. */
export const LOCALE_COOKIE = "locale"

/** The languages besides French. Everyone has each one once the operator has published it (src/i18n/published-languages.ts). */
export const OFFERED_LANGUAGES = LANGUAGES.filter((l): l is Exclude<Language, typeof DEFAULT_LOCALE> => l !== DEFAULT_LOCALE)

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
  from: { imposed?: string | null; chosen?: string | null; asked?: string | null; known?: string | null; acceptLanguage?: string | null; fallback?: string | null },
  available: readonly L[],
): L | null {
  for (const tag of [from.imposed, from.chosen, from.asked, from.known, ...browserLanguages(from.acceptLanguage), from.fallback]) {
    const found = match(tag, available)
    if (found) return found
  }
  return null
}

export const resolveLocale = (offered: readonly string[], from: Parameters<typeof pickLocale>[0]): AppLocale => pickLocale(from, availableLocales(offered)) ?? DEFAULT_LOCALE

/** `lang` for a text in French on a page in `pageLocale`; undefined when it adds nothing. */
export const frenchLang = (pageLocale: string): "fr" | undefined => (pageLocale.split("-")[0] === "fr" ? undefined : "fr")

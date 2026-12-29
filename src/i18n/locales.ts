// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Which language a page is shown in (#648). Pure: read by the request configuration and its tests.
 *
 * Order: the language the organisation imposes, the person's own choice, the browser's languages in
 * their order of preference, French. A language that is not available is skipped at every level.
 */
export const DEFAULT_LOCALE = "fr"

/** Marks every catalogue text, so that a text left out of the catalogue stands out. Tests only. */
export const PSEUDO_LOCALE = "fr-x-pseudo"
export type AppLocale = typeof DEFAULT_LOCALE | typeof PSEUDO_LOCALE

/** Set by the proxy on the pages already converted; everywhere else stays in French. */
export const TRANSLATED_PAGE_HEADER = "x-translated-page"
export const LOCALE_COOKIE = "locale"

const TRANSLATED_PATHS = [
  /^\/confirmation\/[^/]+\/?$/,
  /^\/disponibilites\/[^/]+\/?$/,
  /^\/ne-peux-pas\/[^/]+\/[^/]+\/[^/]+\/?$/,
  /^\/remplacement\/[^/]+\/?$/,
  /^\/waitlist\/[^/]+\/confirm\/?$/,
  /^\/[^/]+\/success\/?$/,
]
export const isTranslatedPath = (pathname: string): boolean => TRANSLATED_PATHS.some((p) => p.test(pathname))

/** French alone, plus the pseudo-language where I18N_PSEUDO is « true » (the E2E tests). */
export const availableLocales = (pseudo: string | undefined = process.env.I18N_PSEUDO): AppLocale[] =>
  pseudo === "true" ? [DEFAULT_LOCALE, PSEUDO_LOCALE] : [DEFAULT_LOCALE]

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

/** The first available language among the imposed, the chosen and the browser's ones, or null. */
export function pickLocale<L extends string>(
  from: { imposed?: string | null; chosen?: string | null; acceptLanguage?: string | null },
  available: readonly L[],
): L | null {
  for (const tag of [from.imposed, from.chosen, ...browserLanguages(from.acceptLanguage)]) {
    const found = match(tag, available)
    if (found) return found
  }
  return null
}

export const resolveLocale = (from: Parameters<typeof pickLocale>[0]): AppLocale => pickLocale(from, availableLocales()) ?? DEFAULT_LOCALE

/** `lang` for a text in French on a page in `pageLocale`; undefined when it adds nothing. */
export const frenchLang = (pageLocale: string): "fr" | undefined => (pageLocale.split("-")[0] === "fr" ? undefined : "fr")

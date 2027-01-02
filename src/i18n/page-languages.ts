// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE, ENGLISH, languageArea, resolveLocale, type AppLocale } from "./locales"
import { associationLanguages, defaultLanguageOf, eventLanguage, languagesOfferedSomewhere, offeredLanguages } from "./offered-languages"
import { isEnglishSitePath } from "./site-paths"

type Asked = {
  pathname: string
  /** The association of the address, if it has one. */
  orgSlug: string | null
  /** The signed-in organiser. */
  user?: { role?: string | null; organizationId?: string | null; language?: string | null }
  /** The choice kept on this browser, and the languages it is set to. */
  chosen?: string
  acceptLanguage: string | null
  /** The sign-up shown in an association's own site: the browser refuses to keep a choice there. */
  framed?: boolean
  /** `?lang=`: the address of an association's page in a language, or the public site's own form, whose route has one address. */
  asked?: string | null
  /** The language of the page that sent a form, where its address names no event. */
  page?: string | null
  /** The language known of the person a personal link belongs to (src/lib/link-language.ts). */
  known?: string | null
}

/** The route the public site's form is sent to. */
const SITE_ROUTE = /^\/api\/public\/signup(\/confirm)?$/

/**
 * The language of a page or a route (#1981), and those it exists in. A volunteers' page: the person's
 * choice first, then the one of the address (`?lang=en`), then the one known of them, then the
 * event's, then the association's default, else French. Never the browser's: an event takes place in
 * one language, and its address always opens in that one. An organiser's choice is the one of their account, then the one made on this
 * browser, on the sign-in page for instance, then their browser's. The public site follows its address
 * (src/i18n/site-paths.ts). The operator reads French: the operator's screens and an association's
 * follow each other without loading the page again. `plain`: the language of a volunteers' page at
 * its address without `?lang=`. `switched`: a volunteers' page that shows the language switch.
 */
export function pageLanguages({ pathname, orgSlug, user, chosen, acceptLanguage, framed, asked, page, known }: Asked): { language: AppLocale; languages: string[]; plain: AppLocale; switched: boolean } {
  // The public site has one address per language: nothing to choose, nothing kept.
  if (orgSlug === null && (isEnglishSitePath(pathname.replace(/^\/og-image\.png(?=\/)/, "")) || (asked === ENGLISH && SITE_ROUTE.test(pathname)))) return { language: ENGLISH, languages: [ENGLISH], plain: ENGLISH, switched: false }
  const area = user?.role === "super_admin" && languageArea(pathname, orgSlug !== null) === "organisers" ? null : languageArea(pathname, orgSlug !== null)
  if (!area) return { language: DEFAULT_LOCALE, languages: [DEFAULT_LOCALE], plain: DEFAULT_LOCALE, switched: false }
  // Signing in, an invitation or a new password, on the site's own address: the association is not
  // known yet, so the browser's language counts as soon as one association offers it.
  const unknown = area === "organisers" && !user && orgSlug === null
  const of = area === "organisers" && user?.organizationId ? { id: user.organizationId } : { slug: orgSlug }
  const association = unknown ? undefined : associationLanguages(of)
  const offered = unknown ? languagesOfferedSomewhere() : offeredLanguages(of)
  const volunteers = area === "volunteers"
  const plain = resolveLocale(offered, { known: volunteers ? eventLanguage(association, pathname) : null, fallback: defaultLanguageOf(association) })
  const own = (area === "organisers" && user?.language) || chosen
  const language = resolveLocale(offered, {
    imposed: volunteers && pathname.startsWith("/api/public/") ? page : null,
    chosen: own,
    asked: volunteers ? asked : null,
    known: volunteers ? known : null,
    acceptLanguage: volunteers ? null : acceptLanguage,
    fallback: plain,
  })
  const languages = framed ? [language] : [DEFAULT_LOCALE, ...offered]
  return { language, languages, plain, switched: volunteers && languages.length > 1 }
}

/**
 * The language an organiser's screens should be in, from their account as it is now: the proxy only
 * knows it from the session cookie, written when they signed in.
 */
export const organiserLanguage = (user: NonNullable<Asked["user"]>, acceptLanguage: string | null, chosen?: string): AppLocale =>
  pageLanguages({ pathname: "/admin", orgSlug: null, user, acceptLanguage, chosen }).language

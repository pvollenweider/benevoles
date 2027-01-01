// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE, ENGLISH, browserLanguages, languageArea, pickLocale, resolveLocale, type AppLocale } from "./locales"
import { associationLanguages, eventLanguage, languagesOfferedSomewhere } from "./offered-languages"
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
  /** `?lang=`, sent by the public site's own form: its route has one address for both languages. */
  asked?: string | null
  /** The language of the page that sent a form, where its address names no event. */
  page?: string | null
  /** The language known of the person a personal link belongs to (src/lib/link-language.ts). */
  known?: string | null
}

/** The route the public site's form is sent to. */
const SITE_ROUTE = /^\/api\/public\/signup(\/confirm)?$/

/**
 * The language of a page or a route (#1981), and those the association offers: the person's choice
 * first, then the event's own or the one known of them, then their browser's, then the association's
 * default, else French. An organiser's choice is the one of their account, then the one made on this
 * browser, on the sign-in page for instance. The public site follows its address
 * (src/i18n/site-paths.ts). The operator reads French: the operator's screens and an association's
 * follow each other without loading the page again. `offer`: the page is not in the browser's
 * language and nobody chose it, so the choice is shown above it.
 */
export function pageLanguages({ pathname, orgSlug, user, chosen, acceptLanguage, framed, asked, page, known }: Asked): { language: AppLocale; languages: string[]; offer: boolean } {
  // The public site has one address per language: nothing to choose, nothing kept.
  if (orgSlug === null && (isEnglishSitePath(pathname.replace(/^\/og-image\.png(?=\/)/, "")) || (asked === ENGLISH && SITE_ROUTE.test(pathname)))) return { language: ENGLISH, languages: [ENGLISH], offer: false }
  const area = user?.role === "super_admin" && languageArea(pathname, orgSlug !== null) === "organisers" ? null : languageArea(pathname, orgSlug !== null)
  if (!area) return { language: DEFAULT_LOCALE, languages: [DEFAULT_LOCALE], offer: false }
  // Signing in, an invitation or a new password, on the site's own address: the association is not
  // known yet, so the browser's language counts as soon as one association offers it.
  const unknown = area === "organisers" && !user && orgSlug === null
  const association = unknown ? undefined : associationLanguages(area === "organisers" && user?.organizationId ? { id: user.organizationId } : { slug: orgSlug })
  const offered = unknown ? languagesOfferedSomewhere() : association?.languages ?? []
  const own = (area === "organisers" && user?.language) || chosen
  const language = resolveLocale(offered, {
    imposed: area === "volunteers" && pathname.startsWith("/api/public/") ? page : null,
    chosen: own,
    known: area === "volunteers" ? known ?? eventLanguage(association, pathname) : null,
    acceptLanguage,
    fallback: association?.defaultLanguage,
  })
  const languages = framed ? [language] : [DEFAULT_LOCALE, ...offered]
  const offer = languages.length > 1 && !own && browserLanguages(acceptLanguage).length > 0 && pickLocale({ acceptLanguage }, languages) !== language
  return { language, languages, offer }
}

/**
 * The language an organiser's screens should be in, from their account as it is now: the proxy only
 * knows it from the session cookie, written when they signed in.
 */
export const organiserLanguage = (user: NonNullable<Asked["user"]>, acceptLanguage: string | null, chosen?: string): AppLocale =>
  pageLanguages({ pathname: "/admin", orgSlug: null, user, acceptLanguage, chosen }).language

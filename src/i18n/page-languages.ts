// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE, ENGLISH, languageArea, resolveLocale, type AppLocale } from "./locales"
import { languagesOfferedSomewhere, offeredLanguages } from "./offered-languages"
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
}

/** The route the public site's form is sent to. */
const SITE_ROUTE = /^\/api\/public\/signup(\/confirm)?$/

/**
 * The language of a page or a route (#1981), and those the association offers: the person's choice
 * first, then their browser's, else French. An organiser's choice is the one of their account,
 * whatever this browser keeps for the volunteers' pages. The public site follows its address (src/i18n/site-paths.ts). The operator reads French: the
 * operator's screens and an association's follow each other without loading the page again.
 */
export function pageLanguages({ pathname, orgSlug, user, chosen, acceptLanguage, framed, asked }: Asked): { language: AppLocale; languages: string[] } {
  // The public site has one address per language: nothing to choose, nothing kept.
  if (orgSlug === null && (isEnglishSitePath(pathname.replace(/^\/og-image\.png(?=\/)/, "")) || (asked === ENGLISH && SITE_ROUTE.test(pathname)))) return { language: ENGLISH, languages: [ENGLISH] }
  const area = user?.role === "super_admin" && languageArea(pathname, orgSlug !== null) === "organisers" ? null : languageArea(pathname, orgSlug !== null)
  if (!area) return { language: DEFAULT_LOCALE, languages: [DEFAULT_LOCALE] }
  // Signing in, an invitation or a new password, on the site's own address: the association is not
  // known yet, so the browser's language counts as soon as one association offers it.
  const unknown = area === "organisers" && !user && orgSlug === null
  const offered = unknown ? languagesOfferedSomewhere() : offeredLanguages(area === "organisers" && user?.organizationId ? { id: user.organizationId } : { slug: orgSlug })
  const language = resolveLocale(offered, { chosen: area === "organisers" && user ? user.language : chosen, acceptLanguage })
  return { language, languages: framed ? [language] : [DEFAULT_LOCALE, ...offered] }
}

/**
 * The language an organiser's screens should be in, from their account as it is now: the proxy only
 * knows it from the session cookie, written when they signed in.
 */
export const organiserLanguage = (user: NonNullable<Asked["user"]>, acceptLanguage: string | null): AppLocale =>
  pageLanguages({ pathname: "/admin", orgSlug: null, user, acceptLanguage }).language

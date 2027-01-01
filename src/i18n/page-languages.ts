// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE, languageArea, resolveLocale, type AppLocale } from "./locales"
import { offeredLanguages } from "./offered-languages"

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
}

/**
 * The language of a page or a route (#1981), and those the association offers: the person's choice
 * first, then their browser's, else French. An organiser's choice is in their account too, for a
 * browser that does not keep it. The public site and the operator read French: the operator's screens
 * and an association's follow each other without loading the page again.
 */
export function pageLanguages({ pathname, orgSlug, user, chosen, acceptLanguage, framed }: Asked): { language: AppLocale; languages: string[] } {
  const area = user?.role === "super_admin" && languageArea(pathname, orgSlug !== null) === "organisers" ? null : languageArea(pathname, orgSlug !== null)
  if (!area) return { language: DEFAULT_LOCALE, languages: [DEFAULT_LOCALE] }
  const offered = offeredLanguages(area === "organisers" && user?.organizationId ? { id: user.organizationId } : { slug: orgSlug })
  const language = resolveLocale(offered, { chosen: chosen ?? (area === "organisers" ? user?.language : null), acceptLanguage })
  return { language, languages: framed ? [language] : [DEFAULT_LOCALE, ...offered] }
}

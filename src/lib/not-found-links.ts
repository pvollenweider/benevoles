// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { orgSlugFromHost } from "./org-subdomain"
import { apexHref, apexLinkBase } from "./apex-links"
import { currentLocale } from "@/i18n/current"
import { englishSiteOpen } from "@/i18n/published-languages"
import { ENGLISH } from "@/i18n/locales"
import { isEnglishSitePath, siteHref, siteLanguage } from "@/i18n/site-paths"
import { viewTexts } from "@/i18n/spoken-texts"
import english from "../../messages/en/public/not-found.json"
import french from "../../messages/fr/public/not-found.json"
import { siteFrame } from "@/lib/site-texts"
import { SITE_NAME } from "@/lib/seo-metadata"
import { trimEndChars } from "./trim-chars"

/** The texts of the 404 page, in the reader's language. Pure: the tab's title needs them in the browser too. */
export const notFoundTexts = viewTexts("notFound", { fr: french, en: english })

/** Its <title> (src/app/not-found.tsx, NotFoundTitle). */
export const notFoundTitle = () => `${notFoundTexts("title")} | ${SITE_NAME}`

/** One way out of the 404 page (src/app/not-found.tsx). */
export type NotFoundLink = { href: string; label: string; description: string }

export type NotFoundLinks = {
  /** The obvious way back: the apex home, or the organization's list of events. */
  primary: { href: string; label: string }
  /** A sentence for volunteers on an organization's host: their personal page has no public address. */
  note: string | null
  /** The other useful pages, in reading order. */
  links: NotFoundLink[]
}

/** The organization of the request, as resolved from x-org-slug (src/lib/resolve-org.ts). */
export type NotFoundOrg = { slug: string }

const ADDRESSES = { features: "/fonctionnalites", documentation: "/doc", volunteerGuide: "/doc/benevole", organiserGuide: "/doc/admin", videos: "/videos", organiserSpace: "/admin/login" } as const
/** A page of the site in the reader's language, when that site is open. */
const here = (href: string): string => (englishSiteOpen() ? siteHref(href, currentLocale()) : href)
const linkTo = (page: keyof typeof ADDRESSES): NotFoundLink => {
  const href = here(ADDRESSES[page])
  const inFrenchOnly = siteLanguage(currentLocale()) === ENGLISH && page !== "organiserSpace" && !isEnglishSitePath(href)
  return {
    href,
    label: `${notFoundTexts(`links.${page}.label`)}${inFrenchOnly ? siteFrame("frenchOnly") : ""}`,
    description: notFoundTexts(`links.${page}.description`, { site: SITE_NAME }),
  }
}

/**
 * The links of the 404 page (« Cette page est tombée à l'eau. »). On the apex: the home, then the
 * features, the documentation, both guides, the videos and the organizer space. On an
 * organization's host the home of that host is the organization's public page, so the primary link
 * leads back to its events; without an org subdomain (localhost, `?org=`), that page needs `?org=`.
 * The label leaves the organization's name out: « de » + a name does not elide (« de Association »).
 * Wording is neutral (no « tu », no « vous »): volunteers and organizers both land here.
 *
 * On the subdomain of no organisation (a typo, a deleted organisation), every page of that host is
 * itself a 404, so the links lead to the main site (`apexUrl`), never back to the same host.
 */
export function notFoundLinks(org: NotFoundOrg | null, host: string, apexUrl: string): NotFoundLinks {
  if (!org) {
    const base = orgSlugFromHost(host) !== null ? trimEndChars(apexUrl, "/") : ""
    const onSite = (link: NotFoundLink): NotFoundLink => ({ ...link, href: `${base}${link.href}` })
    return {
      primary: { href: `${base}${here("/")}`, label: notFoundTexts("home") },
      note: null,
      links: (["features", "documentation", "volunteerGuide", "organiserGuide", "videos", "organiserSpace"] as const).map(linkTo).map(onSite),
    }
  }
  const onOrgHost = orgSlugFromHost(host) !== null
  // The site's pages, on the site's address from the organisation's host (src/lib/apex-links.ts).
  const apexBase = onOrgHost ? apexLinkBase(apexUrl) : null
  return {
    primary: { href: onOrgHost ? "/" : `/?org=${encodeURIComponent(org.slug)}`, label: notFoundTexts("events") },
    note: notFoundTexts("note"),
    links: (["volunteerGuide", "documentation", "videos", "organiserSpace"] as const).map(linkTo).map((link) => ({ ...link, href: apexHref(link.href, apexBase) })),
  }
}

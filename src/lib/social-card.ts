// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { frenchPathOf } from "@/i18n/site-paths"
import { PUBLIC_PAGES } from "@/lib/doc-pages"
import { pageIn } from "@/lib/english-pages"
import { docUnitHref } from "@/lib/doc-href"
import { siteGuides } from "@/lib/guide-texts"
import { siteFrame } from "@/lib/site-texts"
import { DOC_ROLE_INFO, docGroup, type DocUnit } from "@/lib/doc-units"

/**
 * What the social card of a public page shows (src/app/og-image.png/[...page]/route.tsx): where the
 * page sits (« Documentation, Le jour J »), its title in large type, the sentence that sums it up,
 * and who it is for. Every word comes from the page's own registry entry (src/lib/doc-pages.ts) or
 * its unit's front matter (content/guide/<slug>.md), so a card never says anything its page doesn't.
 */
export type SocialCard = {
  /** Small line above the title: the section of the site. */
  eyebrow: string
  title: string
  /** One sentence under the title. */
  detail: string
  /** Bottom line: the audience of a unit, else the site's promise. */
  footer: string
}

export const socialCardFooter = () => siteFrame("card.footer")

function eyebrowOf(path: string): string {
  if (path === "/doc") return siteFrame("card.help")
  if (path.startsWith("/doc/")) return siteFrame("card.documentation")
  if (path.startsWith("/legal/") || path === "/accessibilite") return siteFrame("card.legal")
  if (path === "/blog") return siteFrame("card.blog")
  return siteFrame("card.overview")
}

/** The card of a page path (`/doc/admin`, `/doc/<unit>`...), or null when there is no such page. */
export function socialCardFor(pagePath: string, units: readonly DocUnit[]): SocialCard | null {
  const french = frenchPathOf(pagePath) ?? pagePath
  const entry = PUBLIC_PAGES.find((p) => p.path === french)
  if (entry) {
    const page = pageIn(entry, currentLocale())
    const title = french === "/doc" ? siteGuides("card.index") : page.title
    // An audience page (#872) sits under « Pour qui ? », as its breadcrumb says.
    return { eyebrow: page.audience ? "Pour qui ?" : eyebrowOf(french), title, detail: page.summary, footer: socialCardFooter() }
  }
  const unit = units.find((u) => docUnitHref(u.slug) === pagePath)
  if (!unit) return null
  return {
    eyebrow: siteGuides("card.group", { group: docGroup(unit.group).title }),
    title: unit.title,
    detail: unit.summary,
    footer: siteGuides("card.audience", { both: unit.roles.length > 1 ? "yes" : "no", audience: DOC_ROLE_INFO[unit.roles[0]].label }),
  }
}

/** Every page that has a card: the public pages, then the documentation units (prerendered at build). */
export function socialCardPaths(units: readonly DocUnit[]): string[] {
  return [...PUBLIC_PAGES.map((p) => p.path), ...units.map((u) => `/doc/${u.slug}`)]
}

/** The title's size in pixels: large when short, smaller as it grows, so it stays on three lines at most. */
export function socialCardTitleSize(title: string): number {
  if (title.length <= 28) return 76
  if (title.length <= 48) return 64
  return 54
}

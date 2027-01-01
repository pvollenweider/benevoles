// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import PublicFooter, { REPOSITORY_URL, legalColumn, type FooterColumn, type FooterLink } from "@/components/PublicFooter"
import SiteLanguageLink from "@/components/public/SiteLanguageLink"
import { isFrench, readerTexts } from "@/i18n/current"
import { APP_VERSION } from "@/lib/app-version"
import { INSTANCE_OPERATOR_PATH, isHostedService, siteName, supportUrl } from "@/lib/site"
import { localHref, siteFrame } from "@/lib/site-texts"
import english from "../../../messages/en/public/footer.json"
import french from "../../../messages/fr/public/footer.json"

const STATUS_URL = "https://statut.benevol.app"

/** What an English page links to although it exists in French only; the other French pages are left out. */
const FRENCH_LINKS_KEPT: readonly string[] = ["/doc", "/videos", INSTANCE_OPERATOR_PATH]

/** The links of a column on an English page (#1981): the English pages, and a few French ones that say so. */
function englishLinks(links: readonly FooterLink[]): FooterLink[] {
  return links.flatMap((l) => {
    const href = localHref(l.href)
    if (l.external || href !== l.href || l.href.startsWith("/admin")) return [{ ...l, href }]
    return FRENCH_LINKS_KEPT.includes(l.href) ? [{ ...l, label: `${l.label}${siteFrame("frenchOnly")}` }] : []
  })
}

/**
 * The instance's own pages: on the hosted service, for whom and at what price (« Pour qui ? » #872,
 * pricing #950); then help, the project (sign-in, code, support), legal. The project column
 * carries the instance's name, and the support link only when the instance has one (#760).
 */
export function footerSiteColumns(name: string = siteName(), support: string | null = supportUrl(), hosted: boolean = isHostedService()): readonly FooterColumn[] {
  return [
    ...(hosted
      ? [{
          id: "discover",
          title: siteFrame("footer.discover"),
          links: [
            { href: "/pour-qui", label: siteFrame("footer.audiences") },
            { href: "/fonctionnalites/toutes", label: siteFrame("footer.allFeatures") },
            { href: "/tarifs", label: siteFrame("footer.pricing") },
            { href: "/logiciel-libre-benevoles", label: siteFrame("footer.freeSoftware") },
            { href: "/manifeste", label: siteFrame("footer.manifesto") },
            { href: "/ressources", label: siteFrame("footer.practicalGuides") },
          ],
        }]
      : []),
    {
      id: "help",
      title: siteFrame("footer.help"),
      links: [
        { href: "/doc", label: siteFrame("footer.documentation") },
        { href: "/videos", label: siteFrame("footer.videos") },
        { href: "/nouveautes", label: siteFrame("footer.news") },
        { href: "/blog", label: siteFrame("footer.blog") },
        // The hosted service's status page (#1387), served off its server so it answers in an outage.
        ...(hosted ? [{ href: STATUS_URL, label: siteFrame("footer.status"), external: true }] : []),
      ],
    },
    {
      id: "project",
      title: name,
      links: [
        { href: "/admin/login", label: siteFrame("footer.organisers") },
        { href: REPOSITORY_URL, label: siteFrame("footer.code", { version: APP_VERSION }), external: true, github: true },
        ...(hosted ? [{ href: "/citer", label: siteFrame("footer.press") }] : []),
        ...(support ? [{ href: support, label: siteFrame("footer.support"), external: true }] : []),
      ],
    },
    legalColumn(hosted, readerTexts({ fr: french, en: english })),
  ].map((column) => (isFrench() ? column : { ...column, links: englishLinks(column.links) }))
}

/** The footer of the site's own pages, in their language, with the link to the other one. */
export default function SiteFooter() {
  return <PublicFooter variant="site" columns={footerSiteColumns()} texts={readerTexts({ fr: french, en: english })} language={<SiteLanguageLink className="mt-6" />} />
}

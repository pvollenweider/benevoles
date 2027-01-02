// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
"use client"

import { createContext, useContext, type ReactNode } from "react"
import { currentLocale } from "@/i18n/current"
import { siteHref } from "@/i18n/site-paths"
import { apexHref } from "@/lib/apex-links"
import { useEnglishSite } from "./EnglishSite"
import PublicFooter, { type FooterSite, type FooterTexts } from "./PublicFooter"

/**
 * What an organisation's footer needs from the server (`orgPageFooterSite`, src/lib/urls.ts), for
 * the client pages (#1796): the browser cannot read the server's environment, so the footer of a
 * client page got no site address (relative links, the 308 hop of #933 on an organisation's host)
 * and the upstream name and legal links on a self-hosted instance. The root layout, rendered on
 * the server per request, provides it once.
 */
const FooterSiteContext = createContext<FooterSite | null>(null)

export function FooterSiteProvider({ site, children }: { site: FooterSite; children: ReactNode }) {
  return <FooterSiteContext.Provider value={site}>{children}</FooterSiteContext.Provider>
}

/**
 * The address of one of the site's own pages (/doc/..., /legal/...) from a component shown on an
 * organisation's host too: on the site's address, never a relative link the host answers with a
 * 308 (src/lib/apex-links.ts). Unchanged locally, or outside the provider. On a page in English, the
 * English page when there is one and the site in English is open (#1981).
 */
export function useApexHref(path: string): string {
  const { open } = useEnglishSite()
  return apexHref(open ? siteHref(path, currentLocale()) : path, useContext(FooterSiteContext)?.apexBase)
}

/** PublicFooter for a client page, with the server's footer site. */
export default function OrgPageFooter({ variant = "event", texts }: { variant?: "event" | "embed"; /** The texts in the page's language, on a converted page; French otherwise. */ texts?: FooterTexts }) {
  const site = useContext(FooterSiteContext) ?? undefined
  return <PublicFooter variant={variant} site={site} texts={texts} />
}

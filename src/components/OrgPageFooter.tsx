// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
"use client"

import { createContext, useContext, type ReactNode } from "react"
import PublicFooter, { type FooterSite } from "./PublicFooter"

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

/** PublicFooter for a client page, with the server's footer site. */
export default function OrgPageFooter({ variant = "event" }: { variant?: "event" | "embed" }) {
  const site = useContext(FooterSiteContext) ?? undefined
  return <PublicFooter variant={variant} site={site} />
}

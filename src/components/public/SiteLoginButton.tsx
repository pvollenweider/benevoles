// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import SiteLink from "@/components/public/SiteLink"
import { siteFrame } from "@/lib/site-texts"

const BASE =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"

// DESIGN.md, « Buttons »: the secondary button, a blue outline. Dark theme of the content pages
// (`dark:` is scoped to their frame): the lighter blue keeps the contrast on gray-900.
const ON_PAGE =
  "border-blue-600 text-blue-600 hover:bg-blue-50 focus-visible:outline-blue-600 dark:border-blue-400 dark:text-blue-300 dark:hover:bg-gray-800 dark:focus-visible:outline-blue-400"

// The home page's hero is navy in both themes: white outline and text.
const ON_NAVY = "border-white/70 text-white hover:bg-white/10 focus-visible:outline-white"

/**
 * « Se connecter » at the top right of benevol.app's own public pages (#1668): the way back into
 * the organiser's space for someone who comes back to the site, to `/admin/login` (which returns
 * to the page asked for once signed in). The destination is spoken in the name, after the visible
 * words, so « Label in Name » holds (2.5.3). Never drawn on a volunteer's page (a sign-up, a
 * personal or leader link) nor in an embedded sign-up: they carry the footer's « Espace
 * organisateur » at most, and a volunteer has one task there.
 */
export default function SiteLoginButton({ tone = "page", className = "" }: { tone?: "page" | "navy"; className?: string }) {
  return (
    <SiteLink href="/admin/login" className={`${BASE} ${tone === "navy" ? ON_NAVY : ON_PAGE} ${className}`}>
      {siteFrame("login.label")}{" "}<span className="sr-only">{siteFrame("login.to")}</span>
    </SiteLink>
  )
}

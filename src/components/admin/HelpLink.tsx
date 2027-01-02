// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import DocIcon from "@/components/DocIcon"
import { englishSiteOpen } from "@/i18n/published-languages"
import { loadGuides } from "@/lib/guides"
import { localHref } from "@/lib/site-texts"
import { adminHelpLink, type AdminHelpRoute } from "@/lib/help-links"

/**
 * « Aide : <section> » under a main admin page's title (#568): the page of the documentation that
 * explains this screen (#649, src/lib/help-links.ts), named after the unit's title or heading. A
 * server component: it reads the units of content/guide/; in English, the title of the guide. A new tab, so a form being filled in stays as
 * it is; said visibly (↗) and to screen readers; the book before it (DocIcon, decorative) marks a page of the documentation, as on the public pages. 24 px tall at least (WCAG 2.5.8).
 */
export default function HelpLink({ route }: { route: AdminHelpRoute }) {
  const t = useTranslations("adminShell")
  const { section, href } = adminHelpLink(route, loadGuides())
  return (
    <p className="mt-1 text-sm">
      <a
        href={englishSiteOpen() ? localHref(href) : href}
        target="_blank"
        rel="noopener"
        className="inline-block py-0.5 font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <DocIcon />
        {t.rich("help", { section, span: (chunks) => <span className="sr-only">{chunks}</span> })}
        <span aria-hidden="true" className="font-normal">↗</span>
      </a>
    </p>
  )
}

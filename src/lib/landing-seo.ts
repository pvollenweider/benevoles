// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { CONTACT_EMAIL, REPOSITORY_URL, faqPageNode, jsonLdGraph, organizationNode, softwareApplicationNode, softwareSourceCodeNode, websiteNode, type FaqItem } from "@/lib/structured-data"
import { withMarkdownAlternate } from "@/lib/markdown-paths"
import { INDEXABLE, SITE_NAME, ogLocale, SOCIAL_IMAGE } from "@/lib/seo-metadata"
import { readerTexts } from "@/i18n/current"
import { ENGLISH_HOME_SOURCE, withLanguageAlternates } from "@/lib/english-pages"
import { siteHome } from "@/lib/home-texts"
import { localHref } from "@/lib/site-texts"
import { trimEndChars } from "./trim-chars"

export { CONTACT_EMAIL, REPOSITORY_URL }
export { jsonLdScript } from "@/lib/structured-data"

/**
 * The apex home (www.benevol.app): its metadata and its structured data, in one place. The visible
 * FAQ and the FAQPage JSON-LD both come from LANDING_FAQ_SOURCE, so they cannot drift (search
 * engines ignore, or penalise, structured data that the page does not show). Everything here is
 * a fact the product or the legal pages already state: free (price 0), and no rating or review is
 * published, so none is declared.
 */

export const landingTitle = () => siteHome("meta.title")
/** The platform's own card, shown by the pages without a picture of their own. */
export const ogImageAlt = () => siteHome("meta.card")
export const landingDescription = () => siteHome("meta.description")

/**
 * The source of the home's FAQ (#951): questions written in Markdown, rendered by the page and
 * copied into its FAQPage structured data (src/lib/public-content.ts `renderFaqSource`), so the
 * two cannot drift. Read at runtime: copied into the image by the Dockerfile.
 */
export const LANDING_FAQ_SOURCE = "content/pages/FAQ-ACCUEIL.md"
/** The same in English (#1981). */
export const LANDING_FAQ_ENGLISH = ENGLISH_HOME_SOURCE
export const landingFaqSource = () => readerTexts({ fr: LANDING_FAQ_SOURCE, en: LANDING_FAQ_ENGLISH })

/** Metadata of the apex home: canonical, Open Graph and Twitter card, fully indexable, with its Markdown variant (`/index.html.md`). */
export function landingMetadata(base: string): Metadata {
  const home = localHref("/")
  const url = `${trimEndChars(base, "/")}${home}`
  const title = landingTitle()
  const description = landingDescription()
  const image = { url: home === "/" ? "/og-image.png" : `/og-image.png${home}`, ...SOCIAL_IMAGE, alt: ogImageAlt() }
  const metadata: Metadata = {
    title: { absolute: title },
    description,
    applicationName: SITE_NAME,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: ogLocale(),
      url,
      title,
      description,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
    robots: INDEXABLE,
    category: "software",
  }
  const described = withLanguageAlternates(metadata, base, "/")
  return home === "/" ? withMarkdownAlternate(described, base, "/") : described
}

/**
 * The home's structured data: the site, its publisher, the application, its code and the FAQ the
 * page renders (`faq`, from LANDING_FAQ_SOURCE); no FAQPage when it shows none.
 */
export function landingJsonLd(base: string, faq: readonly FaqItem[]): Record<string, unknown> {
  return jsonLdGraph([
    websiteNode(base),
    organizationNode(base),
    softwareApplicationNode(base, landingDescription()),
    softwareSourceCodeNode(base),
    ...(faq.length > 0 ? [faqPageNode(base, localHref("/"), faq)] : []),
  ])
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { ENGLISH } from "@/i18n/locales"
import { englishSiteOpen } from "@/i18n/published-languages"
import { SITE_PATHS, englishPathOf } from "@/i18n/site-paths"
import { SITE_NAME, absoluteUrl } from "@/lib/seo-metadata"
import type { PublicPage } from "@/lib/doc-pages"
import english from "../../content/en/pages.json"

/** The questions of the English home: its sitemap date is this file's last commit. */
export const ENGLISH_HOME_SOURCE = "content/en/pages/HOME-FAQ.md"

/**
 * The public pages in English (#1981): what differs from their French entry (src/lib/doc-pages.ts),
 * in content/en/pages.json, and their English address (src/i18n/site-paths.ts). Their long texts are
 * under content/en/, one file per French source.
 */
type EnglishPage = Pick<PublicPage, "title" | "summary" | "metaTitle" | "metaDescription" | "source">
export const ENGLISH_PAGES = english as Readonly<Record<string, EnglishPage>>

const named = (text: string) => text.replaceAll("{site}", SITE_NAME)

/** A page's entry in a language: the English one when it exists, else the French one. */
export function pageIn(page: PublicPage, locale: string): PublicPage {
  const text = locale === ENGLISH ? ENGLISH_PAGES[page.path] : undefined
  if (!text) return page
  return { ...page, path: SITE_PATHS[page.path], title: named(text.title), summary: named(text.summary), metaTitle: named(text.metaTitle), metaDescription: named(text.metaDescription), source: text.source }
}

/**
 * The two addresses of a page for search engines (hreflang), French by default, once the English
 * site is open; the page's own canonical stays. While it is closed, the operator's preview is never
 * indexed (the proxy's X-Robots-Tag).
 */
export function withLanguageAlternates(metadata: Metadata, base: string, frenchPath: string, english = englishPathOf(frenchPath), open = englishSiteOpen()): Metadata {
  if (!english || !open) return metadata
  const french = absoluteUrl(base, frenchPath)
  return { ...metadata, alternates: { ...metadata.alternates, languages: { fr: french, en: absoluteUrl(base, english), "x-default": french } } }
}

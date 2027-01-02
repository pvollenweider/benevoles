// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { siteLanguage } from "@/i18n/site-paths"
import fs from "node:fs"
import path from "node:path"
import { ENGLISH_GUIDES, isEnglishGuide } from "@/i18n/guide-paths"
import { currentLocale } from "@/i18n/current"
import { ENGLISH } from "@/i18n/locales"
import { englishGuideFrontMatterSchema, loadDocUnits, parseGuideFile, resolveDocSlug, type DocUnit } from "@/lib/doc-units"
import titles from "../../content/en/guide-titles.json"

/**
 * The guides in the language of the page (#1981). In French, the units of content/guide/. In English,
 * the same list in the same order: a guide of src/i18n/guide-paths.ts has its English file, which
 * holds its title, summary and text only (its audience, group, order and « Voir aussi » are those of
 * the French one); any other one is its French page under an English title that says so, without
 * summary or text. Server only.
 */
export const ENGLISH_GUIDES_DIR = "content/en/guide"
export const ENGLISH_GUIDE_TITLES: Readonly<Record<string, string>> = titles

const englishName = (slug: string): string => ENGLISH_GUIDES[slug] ?? slug

function inEnglish(unit: DocUnit): DocUnit {
  const { slug, roles, group, order } = unit
  const common = { roles, group, order, related: unit.related.map(englishName), legacy: [], aliases: [] }
  const file = ENGLISH_GUIDES[slug]
  if (!file) return { ...common, slug, title: `${ENGLISH_GUIDE_TITLES[slug] ?? unit.title} (in French)`, summary: "", body: "", source: unit.source }
  const source = `${ENGLISH_GUIDES_DIR}/${file}.md`
  const { data, title, body } = parseGuideFile(source, fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), source), "utf-8"), englishGuideFrontMatterSchema)
  return { ...common, slug: file, title, ...(data.meta_title ? { metaTitle: data.meta_title } : {}), summary: data.summary, body, source }
}

// Read once in production, again on each request in development, as the French ones.
let englishUnits: DocUnit[] | null = null

export function loadGuides(locale: string = currentLocale()): DocUnit[] {
  if (siteLanguage(locale) !== ENGLISH) return loadDocUnits()
  if (process.env.NODE_ENV !== "production") return loadDocUnits().map(inEnglish)
  englishUnits ??= loadDocUnits().map(inEnglish)
  return englishUnits
}

/** What a guide's address shows, in a language: on the English site, the guides in English only. */
export function resolveGuide(slug: string, locale: string = currentLocale()): ReturnType<typeof resolveDocSlug> {
  return siteLanguage(locale) === ENGLISH && !isEnglishGuide(slug) ? null : resolveDocSlug(slug, loadGuides(locale))
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Catalogue, CatalogueLink, CatalogueRole, CatalogueStatus, CatalogueType } from "@/lib/feature-catalogue"
import { docUnitHref } from "@/lib/doc-href"
import { slugifyHeading } from "@/lib/heading-anchors"

/**
 * What /fonctionnalites/toutes shows of the catalogue (src/lib/feature-catalogue.ts), and how its
 * filters and its search decide which rows stay. Pure and free of file access, so the page's
 * client component and the tests share it.
 */

export type CatalogueViewRow = {
  name: string
  description: string
  role: CatalogueRole
  status: CatalogueStatus
  type: CatalogueType
  /** Id of the row's section. */
  section: string
  theme: string | null
  href: string
  /** The link leaves the site (a file of the repository). */
  external: boolean
  /** Key of the guide text the search also reads (CatalogueView.guideWords), if any. */
  guide: string | null
  /** Went live less than NEW_FEATURE_DAYS ago (its « Depuis » day). */
  isNew: boolean
}
export type CatalogueViewSection = { id: string; title: string; intro: string }
export type CatalogueView = {
  sections: CatalogueViewSection[]
  rows: CatalogueViewRow[]
  /** For each guide target, the words of the section a row points at (searchWords). */
  guideWords: Record<string, string>
}
export type CatalogueFilter = { query: string; type: string; role: string; status: string; onlyNew: boolean }
export const EMPTY_CATALOGUE_FILTER: CatalogueFilter = { query: "", type: "", role: "", status: "", onlyNew: false }

/** How long a feature is shown as « Nouveau » after its « Depuis » day. */
export const NEW_FEATURE_DAYS = 90

/** `since` (AAAA-MM-JJ) is less than NEW_FEATURE_DAYS before `today` (AAAA-MM-JJ), and not after it. */
export function isNewFeature(since: string | null, today: string): boolean {
  if (!since) return false
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${since}T00:00:00Z`)) / 86_400_000
  return days >= 0 && days < NEW_FEATURE_DAYS
}
export type CatalogueFacet = "type" | "role" | "status"

/** Where a row's « Fiche » leads on the site. */
export function catalogueHref(link: CatalogueLink, repositoryUrl: string): { href: string; external: boolean } {
  if (link.kind === "guide") return { href: docUnitHref(link.slug) + (link.anchor ? `#${link.anchor}` : ""), external: false }
  if (link.kind === "site") return { href: link.path, external: false }
  return { href: `${repositoryUrl}/blob/main/${link.file}`, external: true }
}

/** Lower case, without accents: « Bêta » and « beta » are the same word to the search. */
export function normalizeSearch(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

/** The distinct words of a text (three characters or more), normalized, separated by spaces. */
export function searchWords(markdown: string): string {
  const text = markdown.replace(/<!--[\s\S]*?-->/g, " ").replace(/\]\([^)]*\)/g, " ").replace(/<[^>]+>/g, " ")
  return [...new Set(normalizeSearch(text).match(/[a-z0-9]{3,}/g) ?? [])].join(" ")
}

const HEADING = /^(#{2,6}) +(.*)$/

function sectionRange(lines: readonly string[], anchor: string): [number, number] | null {
  const start = lines.findIndex((l) => {
    const m = HEADING.exec(l)
    return !!m && (slugifyHeading(m[2]) === anchor || l.includes(`id="${anchor}"`))
  })
  if (start < 0) return null
  const level = HEADING.exec(lines[start])![1].length
  let end = start + 1
  while (end < lines.length) {
    const m = /^(#{1,6}) /.exec(lines[end])
    if (m && m[1].length <= level) break
    end++
  }
  return [start, end]
}

/**
 * The part of a guide page a row stands for: the section its anchor names, or, for a row that
 * points at the whole page, the page without the sections other rows cite (so a word of one
 * section does not bring up every row of the page).
 */
export function guideSectionText(markdown: string, anchor: string | null, citedAnchors: readonly string[] = []): string {
  const lines = markdown.split("\n")
  if (anchor) {
    const range = sectionRange(lines, anchor)
    return range ? lines.slice(range[0], range[1]).join("\n") : ""
  }
  for (const cited of citedAnchors) {
    const range = sectionRange(lines, cited)
    if (range) lines.splice(range[0], range[1] - range[0])
  }
  return lines.join("\n")
}

/**
 * The catalogue as the page shows it; `guide(slug)` gives a guide page's Markdown (null when
 * missing), `today` (AAAA-MM-JJ) decides which rows are still new.
 */
export function buildCatalogueView(catalogue: Catalogue, repositoryUrl: string, guide: (slug: string) => string | null, today: string): CatalogueView {
  const cited = new Map<string, string[]>()
  for (const { link } of catalogue.rows) {
    if (link.kind === "guide" && link.anchor) cited.set(link.slug, [...(cited.get(link.slug) ?? []), link.anchor])
  }
  const guideWords: Record<string, string> = {}
  const sectionId = new Map(catalogue.sections.map((s) => [s.title, slugifyHeading(s.title)]))
  const rows = catalogue.rows.map((row): CatalogueViewRow => {
    let key: string | null = null
    if (row.link.kind === "guide") {
      key = `${row.link.slug}#${row.link.anchor ?? ""}`
      if (!(key in guideWords)) {
        const markdown = guide(row.link.slug)
        guideWords[key] = markdown ? searchWords(guideSectionText(markdown, row.link.anchor, cited.get(row.link.slug))) : ""
      }
    }
    return { name: row.name, description: row.description, role: row.role, status: row.status, type: row.type, section: sectionId.get(row.section)!, theme: row.theme, ...catalogueHref(row.link, repositoryUrl), guide: key, isNew: isNewFeature(row.since, today) }
  })
  return { sections: catalogue.sections.map((s) => ({ id: sectionId.get(s.title)!, title: s.title, intro: s.intro })), rows, guideWords }
}

const facetsMatch = (row: CatalogueViewRow, filter: CatalogueFilter, skip?: CatalogueFacet | "onlyNew") =>
  (skip === "onlyNew" || !filter.onlyNew || row.isNew) &&
  (["type", "role", "status"] as const).every((facet) => facet === skip || !filter[facet] || row[facet] === filter[facet])

/** The query is in the row's name or description. */
export function matchesRow(row: CatalogueViewRow, query: string): boolean {
  return normalizeSearch(`${row.name} ${row.description}`).includes(query)
}

/** Every word of the query starts a word of the guide section the row points at. */
export function matchesGuide(row: CatalogueViewRow, query: string, guideWords: Readonly<Record<string, string>>): boolean {
  const words = query.match(/[a-z0-9]{3,}/g)
  if (!words || !row.guide) return false
  const text = ` ${guideWords[row.guide] ?? ""}`
  return words.every((w) => text.includes(` ${w}`))
}

export type CatalogueResult = {
  rows: CatalogueViewRow[]
  /** The rows come from the text of the guides: no name or description has the query. */
  fromGuides: boolean
  /** Rows only the guides match, left out because the list itself has matches (0 once `withGuides`). */
  moreInGuides: number
  /** Rows per value of each facet, the other filters and the query applied. */
  counts: Record<CatalogueFacet, Record<string, number>>
  /** New rows, the other filters and the query applied (what « Nouveautés seulement » would show). */
  newCount: number
}

/**
 * The rows that stay. A word is looked for in names and descriptions first; the text of the guides
 * answers only when the list has nothing, or when the reader asks for it (`withGuides`), so a
 * common word does not bury the rows that are about it.
 */
export function filterCatalogue(view: CatalogueView, filter: CatalogueFilter, withGuides = false): CatalogueResult {
  const query = normalizeSearch(filter.query.trim())
  const direct = (row: CatalogueViewRow) => !query || matchesRow(row, query)
  const guides = (row: CatalogueViewRow) => !!query && !matchesRow(row, query) && matchesGuide(row, query, view.guideWords)
  const inFacets = view.rows.filter((row) => facetsMatch(row, filter))
  const directRows = inFacets.filter(direct)
  const guideRows = inFacets.filter(guides)
  const useGuides = !!query && (withGuides || directRows.length === 0)
  const keep = (row: CatalogueViewRow) => direct(row) || (useGuides && guides(row))
  const counts = { type: {}, role: {}, status: {} } as CatalogueResult["counts"]
  for (const facet of ["type", "role", "status"] as const) {
    for (const row of view.rows) {
      if (facetsMatch(row, filter, facet) && keep(row)) counts[facet][row[facet]] = (counts[facet][row[facet]] ?? 0) + 1
    }
  }
  const newCount = view.rows.filter((row) => row.isNew && facetsMatch(row, filter, "onlyNew") && keep(row)).length
  return {
    rows: inFacets.filter(keep),
    fromGuides: useGuides && directRows.length === 0 && guideRows.length > 0,
    moreInGuides: useGuides ? 0 : guideRows.length,
    counts,
    newCount,
  }
}

/** « 1 fonctionnalité », « 12 fonctionnalités ». */
export function featureCount(n: number): string {
  return `${n} ${n > 1 ? "fonctionnalités" : "fonctionnalité"}`
}

/** The sentence under the page's title: the total and what the two other statuses mean, in words. */
export function catalogueLead(rows: readonly Pick<CatalogueViewRow, "status">[]): string {
  const n = (status: CatalogueStatus) => rows.filter((r) => r.status === status).length
  const options = n("Option")
  const beta = n("Bêta")
  return `${featureCount(rows.length)}, une par ligne, rangées par moment de l'événement. ${options} ${options > 1 ? "sont des options" : "est une option"} à activer et ${beta} ${beta > 1 ? "sont" : "est"} en bêta. Chaque nom ouvre la fiche qui l'explique.`
}

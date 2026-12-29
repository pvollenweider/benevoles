// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { blogPostPath } from "@/lib/blog"
import { PUBLIC_PAGES, pageAvailable, splitTitle } from "@/lib/doc-pages"
import type { LlmsSources } from "@/lib/llms-txt"
import { markdownForPath } from "@/lib/markdown-pages"
import { cleanSitePath } from "@/lib/markdown-paths"

/**
 * The public MCP connector (#1742, lot 1): the site's public pages for an AI assistant, without an
 * account. It exposes exactly what /llms-full.txt and the `.md` variants already expose, through
 * the same builder (`markdownForPath`), so a page that is not public there is not readable here.
 * No organisation data, no database read.
 */

/** Kinds of public pages, as the catalogue groups them. */
export const MCP_PAGE_KINDS = ["page", "guide", "ressource", "blog"] as const
export type McpPageKind = (typeof MCP_PAGE_KINDS)[number]

export type McpPageEntry = { path: string; title: string; summary: string; kind: McpPageKind }

/** A tool result stays far under what a client accepts (about 150 000 characters). */
export const MCP_PAGE_MAX_CHARS = 60_000
export const MCP_SEARCH_MAX_RESULTS = 10
export const MCP_QUERY_MAX_CHARS = 200

/** A page ready to be searched: its text, and its title, summary and text already normalised. */
type IndexedPage = { entry: McpPageEntry; markdown: string; title: string; summary: string; body: string }

/**
 * The pages prepared once per set of sources, which each route reads once per process: preparing
 * about a megabyte of text for every search took most of its time, on the one processor that also
 * serves the site (#1742, audit A2).
 */
const indexes = new WeakMap<LlmsSources, IndexedPage[]>()

function indexOf(s: LlmsSources): IndexedPage[] {
  let index = indexes.get(s)
  if (!index) {
    index = readableEntries(s).map(({ entry, markdown }) => ({
      entry, markdown, title: normaliseForSearch(entry.title), summary: normaliseForSearch(entry.summary), body: normaliseForSearch(markdown),
    }))
    indexes.set(s, index)
  }
  return index
}

/**
 * Every public page that has a Markdown text, in the order of /llms-full.txt: the site's pages,
 * the documentation units, the practical guides, the blog posts. A page without a Markdown source
 * (rendered by its own component) is left out: there is nothing to read.
 */
export const mcpPublicCatalogue = (s: LlmsSources): McpPageEntry[] => indexOf(s).map((p) => p.entry)

function readableEntries(s: LlmsSources): { entry: McpPageEntry; markdown: string }[] {
  const entries: McpPageEntry[] = [{ path: "/", title: "Questions fréquentes (page d'accueil)", summary: s.summary, kind: "page" }]
  for (const page of PUBLIC_PAGES) {
    if (page.path === "/" || !pageAvailable(page)) continue
    entries.push({ path: page.path, title: page.title, summary: page.summary, kind: "page" })
  }
  for (const unit of s.units ?? []) entries.push({ path: `/doc/${unit.slug}`, title: unit.title, summary: unit.summary, kind: "guide" })
  for (const guide of s.ressources ?? []) entries.push({ path: `/ressources/${guide.slug}`, title: guide.title, summary: guide.summary, kind: "ressource" })
  for (const post of s.posts ?? []) entries.push({ path: blogPostPath(post), title: post.title, summary: post.summary, kind: "blog" })
  const seen = new Set<string>()
  return entries.flatMap((entry) => {
    const markdown = seen.has(entry.path) ? null : markdownForPath(entry.path, s)
    if (markdown === null) return []
    seen.add(entry.path)
    return [{ entry, markdown }]
  })
}

/** Lower case, accents removed, anything but letters and digits turned into a space. */
export function normaliseForSearch(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim()
}

/** The words of a query worth matching: two letters or more, at most eight, each once. */
export function searchTerms(query: string): string[] {
  return [...new Set(normaliseForSearch(query.slice(0, MCP_QUERY_MAX_CHARS)).split(" ").filter((w) => w.length >= 2))].slice(0, 8)
}

function occurrences(haystack: string, term: string): number {
  let count = 0
  for (let at = haystack.indexOf(term); at !== -1 && count < 20; at = haystack.indexOf(term, at + term.length)) count++
  return count
}

/** A short excerpt of `text` around the first term found, on one line. */
export function excerptAround(text: string, terms: readonly string[], width = 220): string {
  const flat = text.replace(/\s+/g, " ").trim()
  const lower = flat.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  // NFD can lengthen the text; positions are close enough for an excerpt, never used to cut a word list.
  const first = terms.map((t) => lower.indexOf(t)).filter((i) => i !== -1).sort((a, b) => a - b)[0]
  if (first === undefined) return flat.slice(0, width)
  const start = Math.max(0, first - Math.floor(width / 3))
  return `${start > 0 ? "… " : ""}${flat.slice(start, start + width)}${start + width < flat.length ? " …" : ""}`
}

export type McpSearchHit = McpPageEntry & { excerpt: string; score: number }

/**
 * Pages matching every term of the query, best first: a term in the title counts most, then in the
 * summary, then each occurrence in the text (capped, so a long page does not win by length alone).
 */
export function searchPublicPages(s: LlmsSources, query: string, limit = 5): McpSearchHit[] {
  const terms = searchTerms(query)
  if (terms.length === 0) return []
  const hits: { page: IndexedPage; score: number }[] = []
  for (const page of indexOf(s)) {
    let score = 0
    let all = true
    for (const term of terms) {
      const inTitle = occurrences(page.title, term)
      const inSummary = occurrences(page.summary, term)
      const inBody = occurrences(page.body, term)
      if (inTitle + inSummary + inBody === 0) { all = false; break }
      score += inTitle * 10 + inSummary * 4 + Math.min(inBody, 10)
    }
    if (all) hits.push({ page, score })
  }
  return hits
    .sort((a, b) => b.score - a.score || a.page.entry.path.localeCompare(b.page.entry.path))
    .slice(0, Math.max(1, Math.min(limit, MCP_SEARCH_MAX_RESULTS)))
    // The excerpt reads the whole page again: only for the pages returned.
    .map(({ page, score }) => ({ ...page.entry, score, excerpt: excerptAround(splitTitle(page.markdown).body, terms) }))
}

export type McpPageRead = { found: true; path: string; markdown: string; truncated: boolean } | { found: false }

/**
 * The Markdown of one public page, by its site path (`/doc/x`, `/tarifs`) or its full address on
 * this site. Anything else (another site, an admin or API path, a path with `..`) is not found.
 */
export function readPublicPage(s: LlmsSources, pathOrUrl: string): McpPageRead {
  let pathname = pathOrUrl.trim()
  if (/^https?:\/\//i.test(pathname)) {
    try {
      const url = new URL(pathname)
      if (url.origin !== new URL(s.base).origin) return { found: false }
      pathname = url.pathname
    } catch {
      return { found: false }
    }
  }
  if (!pathname.startsWith("/") || pathname.includes("..") || pathname.length > 300) return { found: false }
  const path = cleanSitePath(pathname.replace(/\.md$/, ""))
  if (path === null) return { found: false }
  const markdown = markdownForPath(path, s)
  if (markdown === null) return { found: false }
  const truncated = markdown.length > MCP_PAGE_MAX_CHARS
  return { found: true, path, markdown: truncated ? `${markdown.slice(0, MCP_PAGE_MAX_CHARS)}\n\n[Texte coupé : la page complète est à l'adresse indiquée en tête.]\n` : markdown, truncated }
}

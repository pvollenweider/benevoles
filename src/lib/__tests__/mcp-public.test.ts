import { describe, expect, it } from "vitest"
import type { LlmsSources } from "../llms-txt"
import { mcpTestSources } from "./mcp-test-sources"
import { markdownForPath } from "../markdown-pages"
import { MCP_PAGE_MAX_CHARS, excerptAround, mcpPublicCatalogue, normaliseForSearch, readPublicPage, searchPublicPages, searchTerms } from "../mcp-public"

const BASE = "https://www.benevol.app"

const s = mcpTestSources()

describe("mcpPublicCatalogue", () => {
  const catalogue = mcpPublicCatalogue(s)

  it("lists only pages that have a Markdown text, each once", () => {
    expect(catalogue.length).toBeGreaterThan(30)
    expect(new Set(catalogue.map((e) => e.path)).size).toBe(catalogue.length)
    for (const entry of catalogue) expect(markdownForPath(entry.path, s), entry.path).not.toBeNull()
  })

  it("covers the site pages, the documentation units, the practical guides and the blog", () => {
    expect(catalogue.find((e) => e.path === "/fonctionnalites")?.kind).toBe("page")
    expect(catalogue.some((e) => e.kind === "guide" && e.path.startsWith("/doc/"))).toBe(true)
    expect(catalogue.some((e) => e.kind === "ressource" && e.path.startsWith("/ressources/"))).toBe(true)
    expect(catalogue.some((e) => e.kind === "blog")).toBe(true)
  })

  it("never lists an admin, API or organisation path", () => {
    for (const entry of catalogue) expect(entry.path).not.toMatch(/^\/(admin|api|super-admin)(\/|$)/)
  })
})

describe("search helpers", () => {
  it("normalises accents, case and punctuation", () => {
    expect(normaliseForSearch("Créneaux : l'Événement !")).toBe("creneaux l evenement")
  })

  it("keeps distinct words of two letters or more, eight at most", () => {
    expect(searchTerms("Le le à créneau  CRÉNEAU")).toEqual(["le", "creneau"])
    expect(searchTerms("a b c")).toEqual([])
    expect(searchTerms("un deux trois quatre cinq six sept huit neuf dix")).toHaveLength(8)
  })

  it("cuts an excerpt around the first term", () => {
    const text = `${"mot ".repeat(100)}rappel automatique ${"fin ".repeat(100)}`
    const excerpt = excerptAround(text, ["rappel"], 80)
    expect(excerpt).toContain("rappel")
    expect(excerpt.startsWith("… ")).toBe(true)
    expect(excerpt.endsWith(" …")).toBe(true)
  })
})

describe("searchPublicPages", () => {
  it("finds the pricing page for « tarifs »", () => {
    const hits = searchPublicPages(s, "tarifs")
    expect(hits[0].path).toBe("/tarifs")
    expect(hits[0].excerpt.length).toBeGreaterThan(0)
  })

  it("requires every term and ignores accents", () => {
    const hits = searchPublicPages(s, "creneaux benevoles", 10)
    expect(hits.length).toBeGreaterThan(0)
    for (const hit of hits) {
      const body = normaliseForSearch(`${hit.title} ${hit.summary} ${markdownForPath(hit.path, s)}`)
      expect(body).toContain("creneaux")
      expect(body).toContain("benevoles")
    }
  })

  it("returns nothing for an empty query or words found nowhere", () => {
    expect(searchPublicPages(s, "  ")).toEqual([])
    expect(searchPublicPages(s, "zzqxjv wwkpq")).toEqual([])
  })

  it("caps the number of results", () => {
    expect(searchPublicPages(s, "benevoles", 3).length).toBeLessThanOrEqual(3)
    expect(searchPublicPages(s, "benevoles", 500).length).toBeLessThanOrEqual(10)
  })

  it("prepares the pages once: later searches and lists read no page again", () => {
    let reads = 0
    const counted: LlmsSources = new Proxy(mcpTestSources(), { get: (target, key, self) => { reads++; return Reflect.get(target, key, self) } })
    const first = searchPublicPages(counted, "tarifs")
    expect(reads).toBeGreaterThan(0)
    reads = 0
    expect(searchPublicPages(counted, "tarifs")).toEqual(first)
    searchPublicPages(counted, "liste d'attente", 10)
    mcpPublicCatalogue(counted)
    expect(reads).toBe(0)
  })

  it("keeps each set of sources apart", () => {
    const other: LlmsSources = { ...mcpTestSources(), posts: [] }
    expect(mcpPublicCatalogue(s).some((e) => e.kind === "blog")).toBe(true)
    expect(mcpPublicCatalogue(other).some((e) => e.kind === "blog")).toBe(false)
  })
})

describe("readPublicPage", () => {
  it("reads a page by its path, with or without a trailing slash, a query or .md", () => {
    const page = readPublicPage(s, "/tarifs")
    expect(page.found).toBe(true)
    if (!page.found) return
    expect(page.markdown).toContain(`${BASE}/tarifs`)
    for (const variant of ["/tarifs/", "/tarifs?x=1", "/tarifs.md"]) expect(readPublicPage(s, variant)).toEqual(page)
  })

  it("reads a page by its full address on this site only", () => {
    expect(readPublicPage(s, `${BASE}/tarifs`).found).toBe(true)
    expect(readPublicPage(s, "https://evil.example/tarifs").found).toBe(false)
    expect(readPublicPage(s, "https://www.benevol.app.evil.example/tarifs").found).toBe(false)
  })

  it("refuses anything that is not a public page", () => {
    for (const bad of ["", "tarifs", "/admin", "/api/admin/events", "/super-admin", "/../etc/passwd", "/doc/../../.env", "/doc/%2e%2e/admin", "/inconnu", "file:///etc/passwd", `/${"x".repeat(400)}`]) {
      expect(readPublicPage(s, bad).found, bad).toBe(false)
    }
  })

  it("cuts a text longer than the cap and says so", () => {
    const long: LlmsSources = { ...s, pages: s.pages.map((p) => (p.path === "/tarifs" ? { ...p, markdown: `# Tarifs\n\n${"mot ".repeat(MCP_PAGE_MAX_CHARS)}` } : p)) }
    const page = readPublicPage(long, "/tarifs")
    expect(page.found && page.truncated).toBe(true)
    if (page.found) {
      expect(page.markdown.length).toBeLessThan(MCP_PAGE_MAX_CHARS + 200)
      expect(page.markdown).toContain("Texte coupé")
    }
  })
})

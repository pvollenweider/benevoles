// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { LlmsSources } from "@/lib/llms-txt"
import { MCP_PAGE_KINDS, MCP_QUERY_MAX_CHARS, MCP_SEARCH_MAX_RESULTS, mcpPublicCatalogue, readPublicPage, searchPublicPages } from "@/lib/mcp-public"
import { SITE_NAME, absoluteUrl } from "@/lib/seo-metadata"

/** Name and version the server announces. The version is the connector's own, not the app's. */
export const MCP_PUBLIC_SERVER_INFO = { name: "benevol-app-docs", title: `${SITE_NAME} : documentation publique`, version: "1.0.0" } as const

const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] })

/**
 * The public documentation server (#1742, lot 1): three read-only tools over the public pages.
 * Each tool carries a title and `readOnlyHint`, split by purpose, as connector directories ask.
 * A fresh instance per request: the transport is stateless.
 */
export function buildPublicMcpServer(sources: LlmsSources): McpServer {
  const server = new McpServer(MCP_PUBLIC_SERVER_INFO, {
    instructions: `Documentation publique de ${SITE_NAME}, logiciel libre de planning des bénévoles. Cherchez avec search_documentation, puis lisez la page avec read_page. Citez l'adresse de la page. Aucune donnée d'organisation ni de bénévole n'est accessible ici.`,
  })
  registerDocumentationTools(server, sources)
  return server
}

/** The documentation tools' names, shared by the public server and the organiser server. */
export const DOCUMENTATION_TOOLS = ["search_documentation", "read_page", "list_pages"] as const

/**
 * Registers the three documentation tools on a server. `onCall` runs once per call: the organiser
 * server counts each call as one item of its daily cap (public content, never personal data).
 */
export function registerDocumentationTools(server: McpServer, sources: LlmsSources, onCall: () => void = () => undefined): void {
  const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const

  server.registerTool("search_documentation", {
    title: "Chercher dans la documentation",
    description: `Cherche dans les pages publiques de ${SITE_NAME} (guides, fonctionnalités, tarifs, pages légales, blog). Renvoie les pages qui contiennent tous les mots, avec un extrait et leur adresse.`,
    inputSchema: { query: z.string().min(2).max(MCP_QUERY_MAX_CHARS).describe("Mots à chercher, en français"), limit: z.number().int().min(1).max(MCP_SEARCH_MAX_RESULTS).optional().describe("Nombre de résultats, 5 par défaut") },
    annotations,
  }, async ({ query, limit }) => {
    onCall()
    const hits = searchPublicPages(sources, query, limit ?? 5)
    if (hits.length === 0) return text("Aucune page ne contient tous ces mots. Essayez moins de mots, ou list_pages pour voir toutes les pages.")
    return text(JSON.stringify(hits.map((h) => ({ title: h.title, path: h.path, url: absoluteUrl(sources.base, h.path), kind: h.kind, summary: h.summary, excerpt: h.excerpt }))))
  })

  server.registerTool("read_page", {
    title: "Lire une page",
    description: `Renvoie le texte Markdown d'une page publique de ${SITE_NAME}, par son chemin (par exemple /doc/admin ou /tarifs) ou son adresse complète sur ce site.`,
    inputSchema: { path: z.string().min(1).max(300).describe("Chemin de la page sur le site, ou son adresse complète") },
    annotations,
  }, async ({ path }) => {
    onCall()
    const page = readPublicPage(sources, path)
    if (!page.found) return { isError: true, ...text("Page introuvable. Utilisez search_documentation ou list_pages pour trouver son chemin.") }
    return text(page.markdown)
  })

  server.registerTool("list_pages", {
    title: "Lister les pages",
    description: `Liste les pages publiques de ${SITE_NAME} avec leur titre, leur résumé et leur chemin. Peut être limitée à un type de page.`,
    inputSchema: { kind: z.enum(MCP_PAGE_KINDS).optional().describe("page : pages du site ; guide : documentation ; ressource : guides pratiques ; blog : articles") },
    annotations,
  }, async ({ kind }) => {
    onCall()
    const pages = mcpPublicCatalogue(sources).filter((p) => !kind || p.kind === kind)
    return text(JSON.stringify(pages.map((p) => ({ title: p.title, path: p.path, kind: p.kind, summary: p.summary }))))
  })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { loadLlmsSources } from "@/lib/llms-sources"
import type { LlmsSources } from "@/lib/llms-txt"
import { servesMarkdown } from "@/lib/markdown-request"
import { readBodyLimited } from "@/lib/mcp-http"
import { buildPublicMcpServer } from "@/lib/mcp-public-server"
import { getClientIp, rateLimit } from "@/lib/rate-limit"

/**
 * The public MCP connector (#1742, lot 1): the site's public documentation for AI assistants, over
 * the MCP « Streamable HTTP » transport, without an account. It reads what /llms-full.txt already
 * publishes and nothing else: no organisation data, no database but the rate limit's.
 *
 * Stateless: one server and one transport per request, answered as plain JSON (no stream to hold
 * open). The apex site only, like /llms.txt: an organisation's host, staging and an unknown host
 * get a 404.
 */
export const dynamic = "force-dynamic"

/** A JSON-RPC message of this connector is a few hundred bytes; anything larger is refused. */
const MAX_BODY_BYTES = 16 * 1024
/** Per address and per minute: enough for an assistant's burst of calls, too few to mirror the site quickly. */
const LIMIT_PER_MINUTE = 60

// The page sources ship in the image and only change with a deploy: read once per process.
let cachedSources: LlmsSources | null = null
const sources = () => (cachedSources ??= loadLlmsSources(true))

const methodNotAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } })

export async function POST(req: Request) {
  if (!servesMarkdown(req.headers.get("host") ?? "", req.headers.has("x-org-slug"))) return notFoundResponse()

  const limit = await rateLimit(getClientIp(req), "mcp_docs", LIMIT_PER_MINUTE, 60_000)
  if (!limit.ok) return tooManyRequestsResponse("Trop de demandes. Réessayez dans une minute.", { headers: { "Retry-After": String(limit.retryAfter) } })

  // Counted while it is read: a chunked body declares no length, and is never read whole first.
  const raw = await readBodyLimited(req, MAX_BODY_BYTES)
  if (raw === null) return new Response(null, { status: 413 })
  let parsedBody: unknown
  try {
    parsedBody = JSON.parse(raw)
  } catch {
    return Response.json({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error" }, id: null }, { status: 400 })
  }

  // One message per request, as on /api/mcp: a batch would run many searches under one count of
  // the per-address limit (audit A2).
  if (Array.isArray(parsedBody) || !parsedBody || typeof parsedBody !== "object") {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request: one JSON-RPC message per request" } }, { status: 400 })
  }
  const server = buildPublicMcpServer(sources())
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  try {
    await server.connect(transport)
    return await transport.handleRequest(req, { parsedBody })
  } finally {
    // The JSON answer is complete when handleRequest resolves; nothing is left to stream.
    void server.close()
  }
}

// No server-to-client stream and no session to end: the transport is stateless.
export const GET = methodNotAllowed
export const DELETE = methodNotAllowed

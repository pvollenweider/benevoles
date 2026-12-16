// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import { loadLlmsSources } from "@/lib/llms-sources"
import type { LlmsSources } from "@/lib/llms-txt"
import { insufficientScope, mcpEndpoints, notFound, readBodyLimited, servesMcp, unauthorizedChallenge } from "@/lib/mcp-http"
import { MCP_PERSONAL_SCOPES } from "@/lib/mcp-oauth"
import { type McpAccessEntry, type McpLogOutcome, logMcpAccess, logMcpRefusal, mcpGloballyEnabled, recordMcpItems, reserveMcpCall, verifyMcpAccessToken } from "@/lib/mcp-oauth-store"
import { MCP_DAILY_ITEM_CAP, MCP_PAGE_LIMIT } from "@/lib/mcp-organiser-tools"
import { TOOL_RESERVATION, TOOL_SCOPES, buildOrganiserMcpServer } from "@/lib/mcp-organiser-server"
import { MCP_LIMITS, limitMcpCaller, mayLogMcpRefusal } from "@/lib/mcp-rate-limits"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { reportError } from "@/lib/report-error"

/**
 * The organiser MCP endpoint (#1742, lot 2): an assistant authorised by an organiser (OAuth, see
 * /api/oauth/token) calls tools on that organiser's organisation. Every request:
 * 1. bearer token in the Authorization header only, checked with the organiser's current rights;
 * 2. a tool needing a scope the token lacks gets a 403 `insufficient_scope` (step-up);
 * 3. one JSON-RPC message per request, an unknown tool refused before anything else;
 * 4. one access log line per call, and no log line means no call (fail-closed);
 * 5. a call refused after the token is read (rate limit, unknown tool, missing right, daily cap)
 *    gets a line too, with why (audit E3), at most MCP_LIMITS.refusalLogPerGrant per minute.
 * Stateless JSON answers. 404 while the connector is closed on the platform.
 */
export const dynamic = "force-dynamic"

const MAX_BODY_BYTES = 64 * 1024

// The public pages behind the documentation tools ship in the image: read once per process.
let cachedDocs: LlmsSources | null = null
const docs = () => (cachedDocs ??= loadLlmsSources(true))

type RpcMessage = { id?: unknown; method?: unknown; params?: { name?: unknown } }

const slowDown = (retryAfter: number) => Response.json({ error: "slow_down" }, { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } })

const rpcError = (id: string | number | null, code: number, message: string, status = 200) =>
  Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } })

/**
 * Writes the access log line of a refused call (audit E3), then returns the refusal unchanged. The
 * line is best effort and bounded per grant: the call is refused either way, and a client stuck on
 * its limit does not write one line per request.
 */
async function refused(grantId: string, entry: McpAccessEntry, outcome: Exclude<McpLogOutcome, "ok">, response: Response): Promise<Response> {
  try {
    if (await mayLogMcpRefusal(grantId)) await logMcpRefusal(entry, outcome)
  } catch (error) {
    reportError("mcp.refusal_log")(error)
  }
  return response
}

export async function POST(req: Request) {
  if (!servesMcp(req) || !(await mcpGloballyEnabled())) return notFound()
  // Before authentication, by address: wide, since a hosted assistant's provider shares its
  // addresses between all its users (audit A3, src/lib/mcp-rate-limits.ts).
  const limit = await rateLimit(getClientIp(req), "mcp_organiser", MCP_LIMITS.mcpPerAddress, 60_000)
  if (!limit.ok) return slowDown(limit.retryAfter)

  const header = req.headers.get("authorization") ?? ""
  const match = /^Bearer ([^\s]+)$/i.exec(header)
  if (new URL(req.url).searchParams.has("access_token")) return unauthorizedChallenge(undefined, "invalid_token")
  if (!match) return unauthorizedChallenge()
  const auth = await verifyMcpAccessToken(match[1], mcpEndpoints().resource)
  if (!auth) return unauthorizedChallenge(undefined, "invalid_token")
  // Then by grant and by organisation: one organisation never uses up another's budget.
  const callerLimit = await limitMcpCaller(auth)
  const who = { organizationId: auth.organizationId, adminUserId: auth.adminUserId, clientId: auth.clientId }
  if (!callerLimit.ok) {
    // The body is not read: the line says which limit refused the request, not what it asked.
    return refused(auth.grantId, { ...who, method: "unknown", tool: null }, callerLimit.by === "org" ? "rate_limited_org" : "rate_limited_grant", slowDown(callerLimit.retryAfter))
  }

  const raw = await readBodyLimited(req, MAX_BODY_BYTES)
  if (raw === null) return new Response(null, { status: 413 })
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return rpcError(null, -32700, "Parse error", 400)
  }
  // One message per request: JSON-RPC batches are not part of the MCP version this server speaks,
  // and refusing them keeps one call, one scope check and one log line.
  if (Array.isArray(body) || !body || typeof body !== "object") return rpcError(null, -32600, "Invalid request: one JSON-RPC message per request", 400)
  const m = body as RpcMessage
  const id = typeof m.id === "string" || typeof m.id === "number" ? m.id : null
  const tool = m.method === "tools/call" ? (typeof m.params?.name === "string" ? m.params.name : "") : null
  const entry = { ...who, method: typeof m.method === "string" ? m.method : "unknown", tool }

  if (tool !== null) {
    // A tool without a declared scope cannot be called: forgetting TOOL_SCOPES fails closed.
    if (!Object.hasOwn(TOOL_SCOPES, tool)) return refused(auth.grantId, entry, "unknown_tool", rpcError(id, -32602, "Unknown tool"))
    const needed = TOOL_SCOPES[tool]
    if (!auth.scopes.includes(needed)) {
      // A right the organisation does not allow: asking for consent again would only loop.
      if ((MCP_PERSONAL_SCOPES as readonly string[]).includes(needed) && !auth.personalDataAllowed) {
        return refused(auth.grantId, entry, "personal_data_refused", rpcError(id, -32001, "Votre organisation n'autorise pas les assistants à recevoir les coordonnées ni les réponses des bénévoles. Un propriétaire peut le permettre dans les paramètres."))
      }
      return refused(auth.grantId, entry, "insufficient_scope", insufficientScope([...new Set([...auth.scopes, needed])]))
    }
  }

  // One log line per call, written before the call (no line, no call). A tool call first reserves
  // the most it can return against the organisation's daily cap, under a lock: pagination alone
  // does not stop a bulk copy, and parallel calls cannot all pass a check made before any is counted.
  let logId: string
  try {
    if (tool !== null) {
      const reserved = await reserveMcpCall(entry, TOOL_RESERVATION[tool] ?? MCP_PAGE_LIMIT, MCP_DAILY_ITEM_CAP)
      if (reserved === null) return refused(auth.grantId, entry, "daily_cap", rpcError(id, -32000, `Limite quotidienne atteinte (${MCP_DAILY_ITEM_CAP} éléments par jour pour l'organisation). Réessayez demain.`))
      logId = reserved
    } else {
      logId = await logMcpAccess(entry)
    }
  } catch (error) {
    reportError("mcp.access_log")(error)
    return Response.json({ error: "temporarily_unavailable", error_description: "Access log unavailable: call refused" }, { status: 503, headers: { "Retry-After": "60" } })
  }

  let items = 0
  const server = buildOrganiserMcpServer(auth, (n) => { items += n }, docs())
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  try {
    await server.connect(transport)
    const response = await transport.handleRequest(req, { parsedBody: body })
    response.headers.set("Cache-Control", "no-store")
    // The real count replaces the reservation; if it cannot be written, the reservation stays (counted high, never low).
    if (tool !== null) await recordMcpItems(logId, items).catch(reportError("mcp.access_log_items"))
    return response
  } finally {
    void server.close()
  }
}

const methodNotAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } })
export const GET = methodNotAllowed
export const DELETE = methodNotAllowed

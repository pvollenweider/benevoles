// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NO_STORE, notFound, readBodyLimited, servesMcp } from "@/lib/mcp-http"
import { oauthError } from "@/lib/mcp-oauth"
import { mcpGloballyEnabled, revokeMcpToken } from "@/lib/mcp-oauth-store"
import { MCP_LIMITS } from "@/lib/mcp-rate-limits"
import { getClientIp, rateLimit } from "@/lib/rate-limit"

/**
 * Token revocation (RFC 7009) for the organiser MCP connector (#1742, lot 2). Revoking any token of
 * a family revokes the whole family. Always 200 for a well-formed request, whether or not the token
 * existed, so the answer reveals nothing.
 */
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  if (!servesMcp(req) || !(await mcpGloballyEnabled())) return notFound()
  // By address (audit A3): revocation proves nothing about the caller, a token is only looked up.
  const limit = await rateLimit(getClientIp(req), "mcp_revoke", MCP_LIMITS.revokePerAddress, 60_000)
  if (!limit.ok) return oauthError("slow_down", "Too many requests", 429, { "Retry-After": String(limit.retryAfter) })
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/x-www-form-urlencoded")) {
    return oauthError("invalid_request", "Body must be application/x-www-form-urlencoded")
  }
  const raw = await readBodyLimited(req, 4096)
  if (raw === null) return oauthError("invalid_request", "Body too large", 413)
  const form = new URLSearchParams(raw)
  const token = form.get("token")
  const clientId = form.get("client_id")
  if (!token || !clientId) return oauthError("invalid_request", "token and client_id are required")
  await revokeMcpToken(token, clientId)
  return new Response(null, { status: 200, headers: NO_STORE })
}

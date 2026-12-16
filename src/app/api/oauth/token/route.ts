// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { mcpEndpoints, NO_STORE, notFound, readBodyLimited, servesMcp } from "@/lib/mcp-http"
import { oauthError } from "@/lib/mcp-oauth"
import { exchangeAuthorizationCode, exchangeRefreshToken, mcpGloballyEnabled } from "@/lib/mcp-oauth-store"
import { MCP_LIMITS } from "@/lib/mcp-rate-limits"
import { getClientIp, rateLimit } from "@/lib/rate-limit"

/**
 * Token endpoint of the organiser MCP connector (#1742, lot 2), RFC 6749 §3.2 for public clients
 * (no client secret; PKCE S256 required). Form-encoded body only. Two grants: authorization_code
 * and refresh_token. 404 while the connector is closed on the platform.
 */
export const dynamic = "force-dynamic"

const MAX_BODY_BYTES = 8 * 1024

export async function POST(req: Request) {
  if (!servesMcp(req) || !(await mcpGloballyEnabled())) return notFound()
  // By address only (audit A3, src/lib/mcp-rate-limits.ts), wide for a provider's shared addresses.
  // Not by client_id: hosted assistants use one client_id for all their users, so it would be
  // shared like the address. Not by token family: a refresh token is single use, and a second
  // presentation deletes its family, so one family cannot be replayed at any rate.
  const limit = await rateLimit(getClientIp(req), "mcp_token", MCP_LIMITS.tokenPerAddress, 60_000)
  if (!limit.ok) return oauthError("slow_down", "Too many requests", 429, { "Retry-After": String(limit.retryAfter) })

  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/x-www-form-urlencoded")) {
    return oauthError("invalid_request", "Body must be application/x-www-form-urlencoded")
  }
  const raw = await readBodyLimited(req, MAX_BODY_BYTES)
  if (raw === null) return oauthError("invalid_request", "Body too large", 413)
  const form = new URLSearchParams(raw)
  // A parameter given twice is refused (RFC 6749 §3.2).
  for (const key of new Set(form.keys())) if (form.getAll(key).length > 1) return oauthError("invalid_request", `Repeated parameter: ${key}`)
  if (req.headers.has("authorization")) return oauthError("invalid_client", "Only public clients are supported", 401)

  const clientId = form.get("client_id")
  if (!clientId) return oauthError("invalid_client", "client_id is required", 401)
  const resource = form.get("resource")
  const expected = mcpEndpoints().resource

  const grantType = form.get("grant_type")
  let result
  if (grantType === "authorization_code") {
    const code = form.get("code")
    const redirectUri = form.get("redirect_uri")
    const codeVerifier = form.get("code_verifier")
    if (!code || !redirectUri || !codeVerifier) return oauthError("invalid_request", "code, redirect_uri and code_verifier are required")
    result = await exchangeAuthorizationCode({ code, clientId, redirectUri, codeVerifier, resource }, expected)
  } else if (grantType === "refresh_token") {
    const refreshToken = form.get("refresh_token")
    if (!refreshToken) return oauthError("invalid_request", "refresh_token is required")
    result = await exchangeRefreshToken({ refreshToken, clientId, resource, scope: form.get("scope") }, expected)
  } else {
    return oauthError("unsupported_grant_type", "Only authorization_code and refresh_token are supported")
  }

  if (!result.ok) return oauthError(result.error, result.description)
  return Response.json(result.tokens, { headers: NO_STORE })
}

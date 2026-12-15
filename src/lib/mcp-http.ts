// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { MCP_DEFAULT_SCOPES, MCP_SCOPES, mcpResourceUrl } from "@/lib/mcp-oauth"
import { siteName } from "@/lib/site"
import { apexBaseUrl, isKnownHost } from "@/lib/urls"

/**
 * Addresses and HTTP answers shared by the organiser MCP connector's routes (#1742, lot 2):
 * discovery metadata, the token and revocation endpoints and the protected MCP endpoint.
 */

/** The connector answers on the site's own host only: never an organisation's host or an unknown one. */
export function servesMcp(req: Request): boolean {
  const hostname = (req.headers.get("host") ?? "").split(":")[0]
  return !req.headers.has("x-org-slug") && isKnownHost(hostname)
}

export function mcpEndpoints(base = apexBaseUrl()) {
  const root = base.replace(/\/+$/, "")
  return {
    issuer: root,
    resource: mcpResourceUrl(root),
    resourceMetadata: `${root}/.well-known/oauth-protected-resource/api/mcp`,
    authorization: `${root}/admin/assistants/autoriser`,
    token: `${root}/api/oauth/token`,
    revocation: `${root}/api/oauth/revoke`,
    // The organiser guide comes with lot 3; until then the documentation index.
    documentation: `${root}/doc`,
  }
}

/** RFC 9728: what the protected resource says about itself. */
export function protectedResourceMetadata(base?: string) {
  const e = mcpEndpoints(base)
  return {
    resource: e.resource,
    authorization_servers: [e.issuer],
    scopes_supported: [...MCP_SCOPES],
    bearer_methods_supported: ["header"],
    resource_name: siteName(),
    resource_documentation: e.documentation,
  }
}

/** RFC 8414: what the authorisation server says about itself. No registration endpoint: clients use a CIMD. */
export function authorizationServerMetadata(base?: string) {
  const e = mcpEndpoints(base)
  return {
    issuer: e.issuer,
    authorization_endpoint: e.authorization,
    token_endpoint: e.token,
    revocation_endpoint: e.revocation,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [...MCP_SCOPES],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    service_documentation: e.documentation,
  }
}

export const NO_STORE = { "Cache-Control": "no-store", Pragma: "no-cache" } as const

/** 401 with the challenge MCP clients follow to discover the authorisation server. */
export function unauthorizedChallenge(base?: string, error?: "invalid_token"): Response {
  const e = mcpEndpoints(base)
  const parts = [`Bearer resource_metadata="${e.resourceMetadata}"`, `scope="${MCP_DEFAULT_SCOPES.join(" ")}"`]
  if (error) parts.push(`error="${error}"`)
  return Response.json({ error: error ?? "unauthorized", error_description: "Authorization required" }, { status: 401, headers: { ...NO_STORE, "WWW-Authenticate": parts.join(", ") } })
}

/** 403 asking the client to authorise again with `scopes` (the union of what it has and what it needs). */
export function insufficientScope(scopes: readonly string[], base?: string): Response {
  const e = mcpEndpoints(base)
  return Response.json(
    { error: "insufficient_scope", error_description: "This tool needs more rights" },
    { status: 403, headers: { ...NO_STORE, "WWW-Authenticate": `Bearer error="insufficient_scope", scope="${scopes.join(" ")}", resource_metadata="${e.resourceMetadata}"` } },
  )
}

export const notFound = () => new Response(null, { status: 404, headers: NO_STORE })

/**
 * The request body as text, or null when it is larger than `maxBytes`: refused from its declared
 * length when there is one, else counted while it is read, so an oversized body is never buffered.
 */
export async function readBodyLimited(req: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(req.headers.get("content-length") ?? "0")
  if (!Number.isFinite(declared) || declared > maxBytes) return null
  if (!req.body) return ""
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString("utf8")
}

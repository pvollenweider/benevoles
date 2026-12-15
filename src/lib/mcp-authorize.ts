// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { McpClientError, resolveMcpClient, type McpClient } from "@/lib/mcp-client-metadata"
import { authorizationRedirect, isPkceChallenge, redirectUriAllowed, requestedScopes, sameResource, type McpScope } from "@/lib/mcp-oauth"

/**
 * The checks of an authorisation request (#1742, lot 2), shared by the consent page and its action
 * (which runs them again: nothing from the form is trusted). Order matters (RFC 6749 §4.1.2.1):
 * until the client and its redirect URI are known good, an error is shown on our page and never
 * sent anywhere; after that, errors go back to the client's redirect URI.
 */

export type AuthorizeParams = {
  response_type?: string
  client_id?: string
  redirect_uri?: string
  code_challenge?: string
  code_challenge_method?: string
  scope?: string
  state?: string
  resource?: string
}

export type AuthorizeCheck =
  | { kind: "show-error"; message: string }
  | { kind: "redirect"; to: string }
  | { kind: "ok"; client: McpClient; redirectUri: string; scopes: McpScope[]; codeChallenge: string; state: string | undefined; resource: string }

const MAX_STATE = 512

/** Reads one value of a search-params record: a repeated parameter is refused as missing. */
export function single(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined
}

export async function checkAuthorizeRequest(p: AuthorizeParams, expectedResource: string, issuer: string, resolve: (id: string) => Promise<McpClient> = resolveMcpClient): Promise<AuthorizeCheck> {
  if (!p.client_id) return { kind: "show-error", message: "La demande ne dit pas quel assistant la fait." }
  let client: McpClient
  try {
    client = await resolve(p.client_id)
  } catch (error) {
    if (error instanceof McpClientError) return { kind: "show-error", message: "Cet assistant n'a pas pu être identifié. Il n'a pas été autorisé." }
    throw error
  }
  const redirectUri = p.redirect_uri ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : undefined)
  if (!redirectUri || !redirectUriAllowed(redirectUri, client.redirectUris)) {
    return { kind: "show-error", message: "L'adresse de retour de cet assistant n'est pas celle qu'il a déclarée. Il n'a pas été autorisé." }
  }
  const state = p.state && p.state.length <= MAX_STATE ? p.state : undefined
  const back = (error: string, description: string): AuthorizeCheck => ({ kind: "redirect", to: authorizationRedirect(redirectUri, { error, error_description: description, state, iss: issuer }) })

  if (p.state && p.state.length > MAX_STATE) return back("invalid_request", "state too long")
  if (p.response_type !== "code") return back("unsupported_response_type", "Only response_type=code is supported")
  if (p.code_challenge_method !== "S256" || !isPkceChallenge(p.code_challenge)) return back("invalid_request", "PKCE with S256 is required")
  if (p.resource !== undefined && !sameResource(p.resource, expectedResource)) return back("invalid_target", "Unknown resource")
  return { kind: "ok", client, redirectUri, scopes: requestedScopes(p.scope), codeChallenge: p.code_challenge, state, resource: expectedResource }
}

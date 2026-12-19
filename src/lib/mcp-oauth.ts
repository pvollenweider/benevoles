// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { trimEndChars } from "./trim-chars"

/**
 * The pure rules of the organiser MCP connector's authorisation (#1742, lot 2): scopes, PKCE,
 * redirect URIs, token format and lifetimes, the resource identifier. No database, no request:
 * the store (src/lib/mcp-oauth-store.ts) and the routes call these. Design and threat model in
 * docs/mcp/.
 */

/**
 * What an assistant may be allowed, each a separate consent line. Few, and none sends anything:
 * « draft:messages » (lot 4) only stores a draft the organiser reviews and sends from the app;
 * « propose:changes » (lot 5) only stores proposed event changes, or a new event (5b), the organiser reviews and applies.
 * Only scopes with a tool behind them, so no consent screen or get_connection ever promises a right
 * the server cannot serve. A grant stored with a scope missing here loses it at once
 * (effectiveScopes keeps known scopes only).
 */
export const MCP_SCOPES = ["read:events", "read:registrations", "read:contacts", "read:answers", "draft:messages", "propose:changes"] as const
export type McpScope = (typeof MCP_SCOPES)[number]

export const MCP_SCOPE_LABELS: Record<McpScope, string> = {
  "read:events": "Voir vos événements, leurs créneaux et leur remplissage",
  "read:registrations": "Voir les inscriptions : prénom, nom, créneau et statut",
  // These two also give the person's first and last name, even without read:registrations: the
  // label says so (audit E4).
  "read:contacts": "Voir le nom, l'email et le téléphone des bénévoles",
  "read:answers": "Voir les réponses aux questions et les commentaires des bénévoles, avec leur nom",
  "draft:messages": "Préparer des brouillons de messages, que vous relisez et envoyez vous-même",
  "propose:changes": "Proposer des événements et des changements de créneaux, de secteurs et de questions, que vous relisez et appliquez vous-même",
}

/** The scopes that reach volunteers' personal data: usable only while the owner allows it (Organization.mcpPersonalDataAllowed). */
export const MCP_PERSONAL_SCOPES: readonly McpScope[] = ["read:contacts", "read:answers"]

/** Scopes without the personal ones when the organisation does not allow them. */
export function scopesAllowedByOrganisation<T extends string>(scopes: readonly T[], personalDataAllowed: boolean): T[] {
  return personalDataAllowed ? [...scopes] : scopes.filter((s) => !(MCP_PERSONAL_SCOPES as readonly string[]).includes(s))
}

/** What a client gets when it names nothing: the least. Also the scope of the 401 challenge. */
export const MCP_DEFAULT_SCOPES: readonly McpScope[] = ["read:events"]

export const MCP_CODE_TTL_SECONDS = 60
/** Long enough that a client is not refreshing all the time; rights are rechecked on every call anyway. */
export const MCP_ACCESS_TTL_SECONDS = 30 * 60
export const MCP_REFRESH_TTL_SECONDS = 30 * 24 * 3600
/** A token family (one consent) ends after this, whatever the refreshes: the organiser consents again. */
export const MCP_FAMILY_MAX_AGE_SECONDS = 90 * 24 * 3600

/** The scopes of a `scope` parameter that this server knows, each once, in canonical order. Unknown names are dropped. */
export function parseScopes(scope: string | null | undefined): McpScope[] {
  const asked = new Set((scope ?? "").split(/\s+/).filter(Boolean))
  return MCP_SCOPES.filter((s) => asked.has(s))
}

/** Requested scopes, or the default when the request names none this server knows. */
export function requestedScopes(scope: string | null | undefined): McpScope[] {
  const parsed = parseScopes(scope)
  return parsed.length > 0 ? parsed : [...MCP_DEFAULT_SCOPES]
}

/**
 * What a consent grants when this organiser already authorised this assistant (staging trial, 17
 * December 2026): the requested scopes plus the earlier ones the consent screen showed as kept.
 * Clients such as Claude Code ask only for the scope of the challenge they met (the 401 asks for
 * read:events), so replacing the grant's scopes with the request silently dropped every other right
 * the organiser had given. A kept scope counts only if the screen showed it AND the grant still holds
 * it, so the result never exceeds what the organiser saw, and a revocation in between keeps nothing.
 * Canonical order, each once.
 */
export function consentScopes(requested: readonly string[], shownKept: readonly string[], stillGranted: readonly string[]): McpScope[] {
  return MCP_SCOPES.filter((s) => requested.includes(s) || (shownKept.includes(s) && stillGranted.includes(s)))
}

/** The earlier scopes of this assistant the consent screen shows as kept: granted before, not asked again. */
export function keptScopes(requested: readonly string[], previouslyGranted: readonly string[]): McpScope[] {
  return MCP_SCOPES.filter((s) => previouslyGranted.includes(s) && !requested.includes(s))
}

/** Scopes valid for a call: the token's, cut down to what the grant still allows. */
export function effectiveScopes(tokenScopes: readonly string[], grantScopes: readonly string[]): McpScope[] {
  return MCP_SCOPES.filter((s) => tokenScopes.includes(s) && grantScopes.includes(s))
}

/** A new random secret (codes, tokens): 256 bits, base64url, with a prefix secret scanners can match. */
export function newSecret(prefix: "bvc" | "bva" | "bvr"): string {
  return `${prefix}_${randomBytes(32).toString("base64url")}`
}

/** RFC 7636: 43 to 128 characters of [A-Z a-z 0-9 - . _ ~]. */
const PKCE_VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/
/** An S256 challenge is the base64url of a SHA-256: 43 characters. */
const PKCE_CHALLENGE = /^[A-Za-z0-9\-_]{43}$/

export function isPkceChallenge(challenge: string | null | undefined): challenge is string {
  return typeof challenge === "string" && PKCE_CHALLENGE.test(challenge)
}

/** Whether `verifier` matches an S256 `challenge`, compared in constant time. */
export function verifyPkceS256(verifier: string | null | undefined, challenge: string): boolean {
  if (typeof verifier !== "string" || !PKCE_VERIFIER.test(verifier) || !isPkceChallenge(challenge)) return false
  const computed = Buffer.from(createHash("sha256").update(verifier, "ascii").digest("base64url"))
  const expected = Buffer.from(challenge)
  return computed.length === expected.length && timingSafeEqual(computed, expected)
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"])

/**
 * Whether a requested redirect URI is one the client registered: the exact string, except a
 * loopback HTTP address (a desktop or command-line client, RFC 8252 §7.3), whose port is chosen
 * at run time: then the registered address with only its port changed, compared as written, so an
 * empty query, `..`, `%2e`, a backslash, a tab or a numeric host do not pass (audit E6). Never a
 * fragment, not even an empty one.
 */
export function redirectUriAllowed(requested: string, registered: readonly string[]): boolean {
  if (requested.includes("#")) return false
  let asked: URL
  try {
    asked = new URL(requested)
  } catch {
    return false
  }
  if (asked.username || asked.password) return false
  return registered.some((r) => {
    if (r === requested) return true
    let reg: URL
    try {
      reg = new URL(r)
    } catch {
      return false
    }
    if (reg.protocol !== "http:" || !LOOPBACK_HOSTS.has(reg.hostname) || asked.protocol !== "http:") return false
    reg.port = asked.port
    return reg.href === requested
  })
}

/** A redirect URI a client may register: HTTPS, or HTTP on a loopback address; no fragment (not even an empty one), no credentials. */
export function isRegistrableRedirectUri(uri: string): boolean {
  if (uri.includes("#")) return false
  let u: URL
  try {
    u = new URL(uri)
  } catch {
    return false
  }
  if (u.hash || u.username || u.password) return false
  return u.protocol === "https:" || (u.protocol === "http:" && LOOPBACK_HOSTS.has(u.hostname))
}

/** The URI an authorisation answer goes back to, with its parameters (state and issuer always echoed). */
export function authorizationRedirect(redirectUri: string, params: Record<string, string | undefined>): string {
  const target = new URL(redirectUri)
  for (const [key, value] of Object.entries(params)) if (value !== undefined) target.searchParams.set(key, value)
  return target.toString()
}

/** The organiser connector's resource identifier (RFC 8707): the MCP endpoint on the apex host. */
export function mcpResourceUrl(apexBase: string): string {
  return `${trimEndChars(apexBase, "/")}/api/mcp`
}

/** Two resource identifiers are the same, fragment and one trailing slash aside. */
export function sameResource(a: string | null | undefined, b: string): boolean {
  if (!a) return false
  const clean = (v: string) => v.split("#", 1)[0].replace(/\/$/, "")
  return clean(a) === clean(b)
}

/** An OAuth error body (RFC 6749 §5.2), with no-store as the spec asks for token answers. */
export function oauthError(error: string, description: string, status = 400, headers: Record<string, string> = {}): Response {
  return Response.json({ error, error_description: description }, { status, headers: { "Cache-Control": "no-store", Pragma: "no-cache", ...headers } })
}

/**
 * What the owner's switch offers (#1742, beta « aiAssistants »): an organisation already on keeps
 * its switch (what is in use never depends on the beta); otherwise the switch only while the
 * organisation may adopt the capability, a pointer to the beta while the capability is open but the
 * organisation does not take part, and nothing to switch while the operator has not opened it.
 */
export type McpSwitchOffer = "switch" | "join_beta" | "unavailable"
/**
 * Whether Paramètres links the assistants page: only once the platform connector is open, and for an
 * organisation that has the assistants on or may adopt the beta capability (it takes part in the beta
 * and « aiAssistants » is open), like the other beta settings. An organisation outside the beta sees
 * nothing (maintainer's decision, 17 December 2026); the page itself still explains how to join.
 */
export function mcpAssistantsLinkVisible(enabled: boolean, canAdopt: boolean, globallyOpen: boolean): boolean {
  return globallyOpen && (enabled || canAdopt)
}

export function mcpSwitchOffer(enabled: boolean, canAdopt: boolean, capabilityOpen: boolean): McpSwitchOffer {
  if (enabled || canAdopt) return "switch"
  return capabilityOpen ? "join_beta" : "unavailable"
}


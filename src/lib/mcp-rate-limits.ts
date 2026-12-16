// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { rateLimit } from "@/lib/rate-limit"

/**
 * Per-minute limits of the organiser MCP connector (#1742, audit A3). Hosted assistants call from
 * addresses their provider shares between all its users: a limit by address alone lets one
 * organisation use up the budget of every other one behind the same provider. So:
 * - an authenticated request counts against its grant and its organisation, the limits that stop
 *   one organisation from crowding out another;
 * - the limit by address stays before authentication, where nothing else identifies the caller,
 *   but wide enough for a provider's shared addresses: it only bounds the cost of anonymous
 *   requests (a token lookup each), never the normal traffic of many organisations.
 *
 * All of them stay open when the counter store fails (they are not in FAIL_CLOSED_ROUTES): they
 * guard against load, not a secret. Tokens and codes are 256-bit random values that no rate of
 * guessing reaches, and the organisation's daily item cap, which bounds what can be read, refuses
 * when its own store fails (reserveMcpCall, src/lib/mcp-oauth-store.ts).
 */
export const MCP_LIMITS = {
  /** /api/mcp before authentication, per address. */
  mcpPerAddress: 600,
  /** /api/mcp per grant (one assistant of one organiser): a busy conversation stays far below. */
  mcpPerGrant: 120,
  /** /api/mcp per organisation, all its grants together. */
  mcpPerOrganisation: 300,
  /** /api/oauth/token per address: a token family refreshes once an hour. */
  tokenPerAddress: 120,
  /** /api/oauth/revoke per address. */
  revokePerAddress: 60,
  /** Consent per organiser account: a person answering a consent screen. */
  consentPerAccount: 20,
  /** Consent per address, before the account's own budget: an office behind one address. */
  consentPerAddress: 60,
} as const

const MINUTE = 60_000

export type LimitResult = { ok: boolean; retryAfter: number }

/**
 * The limits of an authenticated MCP request: its grant first, then its organisation. A request
 * refused by its grant's limit is not counted against the organisation, so one assistant that
 * loops does not take the budget of the organisation's other assistants.
 */
export async function limitMcpCaller(auth: { grantId: string; organizationId: string }): Promise<LimitResult> {
  const grant = await rateLimit(auth.grantId, "mcp_grant", MCP_LIMITS.mcpPerGrant, MINUTE)
  if (!grant.ok) return grant
  return rateLimit(auth.organizationId, "mcp_org", MCP_LIMITS.mcpPerOrganisation, MINUTE)
}

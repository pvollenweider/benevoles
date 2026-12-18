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
 * All of them but the draft limit stay open when the counter store fails (they are not in FAIL_CLOSED_ROUTES): they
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
  /**
   * Access log lines of refused calls per grant (audit E3): the first ones of each minute are what
   * an operator needs to see a probe or a loop, and the bound keeps a client hammering its limit
   * from writing one line per refused request.
   */
  refusalLogPerGrant: 20,
  /** Message drafts per grant and per hour (lot 4): a write, so it refuses while the store fails. */
  draftsPerGrantPerHour: 10,
  /** Drafts waiting for review per organisation, counted under a lock when one is created. */
  draftsPendingPerOrganisation: 20,
  /** Proposed event changes or revisions per grant and per hour (lot 5): a write, refuses while the store fails. */
  proposalsPerGrantPerHour: 10,
  /** Proposals waiting for review per organisation, counted under a lock when one is created. */
  proposalsPendingPerOrganisation: 20,
} as const

const MINUTE = 60_000

export type LimitResult = { ok: boolean; retryAfter: number }

/**
 * The limits of an authenticated MCP request: its grant first, then its organisation. A request
 * refused by its grant's limit is not counted against the organisation, so one assistant that
 * loops does not take the budget of the organisation's other assistants. `by` says which limit
 * refused it (the access log line, audit E3).
 */
export async function limitMcpCaller(auth: { grantId: string; organizationId: string }): Promise<LimitResult & { by?: "grant" | "org" }> {
  const grant = await rateLimit(auth.grantId, "mcp_grant", MCP_LIMITS.mcpPerGrant, MINUTE)
  if (!grant.ok) return { ...grant, by: "grant" }
  const org = await rateLimit(auth.organizationId, "mcp_org", MCP_LIMITS.mcpPerOrganisation, MINUTE)
  return org.ok ? org : { ...org, by: "org" }
}

/** Whether this grant may write one more message draft this hour (MCP_LIMITS.draftsPerGrantPerHour; fails closed). */
export async function mayDraftMessage(grantId: string): Promise<LimitResult> {
  return rateLimit(grantId, MCP_DRAFT_ROUTE, MCP_LIMITS.draftsPerGrantPerHour, 60 * MINUTE)
}

/** The rate-limit route of message drafts, in FAIL_CLOSED_ROUTES. */
export const MCP_DRAFT_ROUTE = "mcp_draft_grant"

/** Whether this grant may propose or revise event changes once more this hour (fails closed). */
export async function mayProposeChanges(grantId: string): Promise<LimitResult> {
  return rateLimit(grantId, MCP_PROPOSAL_ROUTE, MCP_LIMITS.proposalsPerGrantPerHour, 60 * MINUTE)
}

/** The rate-limit route of proposed changes, in FAIL_CLOSED_ROUTES. */
export const MCP_PROPOSAL_ROUTE = "mcp_proposal_grant"

/** Whether a refused call of this grant still gets its access log line this minute (MCP_LIMITS.refusalLogPerGrant). */
export async function mayLogMcpRefusal(grantId: string): Promise<boolean> {
  return (await rateLimit(grantId, "mcp_refusal_log", MCP_LIMITS.refusalLogPerGrant, MINUTE)).ok
}

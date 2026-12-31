// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { checkAuthorizeRequest } from "@/lib/mcp-authorize"
import { mcpEndpoints } from "@/lib/mcp-http"
import { authorizationRedirect, parseScopes, scopesAllowedByOrganisation } from "@/lib/mcp-oauth"
import { createAuthorizationCode, mcpGloballyEnabled } from "@/lib/mcp-oauth-store"
// The consent reads the AdminUser and Organization rows by their own ids (not tenant-scoped models).
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import { MCP_LIMITS } from "@/lib/mcp-rate-limits"
import { getClientIp, rateLimit } from "@/lib/rate-limit"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("accountAnswers")

/**
 * The organiser's answer on the consent screen of the MCP connector (#1742, lot 2). Everything is
 * checked again here (the page's checks are not trusted): the account and its organisation now,
 * the client fetched again, its redirect URI, PKCE, the resource. Answers the address to send the
 * browser to: the assistant's redirect URI with a one-time code, or with access_denied.
 * Same-origin JSON only, like every admin mutation (proxy, src/lib/request-origin.ts).
 */
const bodySchema = z.strictObject({
  decision: z.enum(["allow", "deny"]),
  params: z.strictObject({
    response_type: z.string().max(20).optional(),
    client_id: z.string().max(500).optional(),
    redirect_uri: z.string().max(2000).optional(),
    code_challenge: z.string().max(200).optional(),
    code_challenge_method: z.string().max(20).optional(),
    scope: z.string().max(500).optional(),
    state: z.string().max(1000).optional(),
    resource: z.string().max(500).optional(),
  }),
  // The earlier rights the screen showed as kept: never more than these are added to the request.
  kept: z.array(z.string().max(50)).max(10).optional(),
})

export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { session, organizationId } = guard
  // The super admin has no organisation of its own to delegate.
  if (session.user?.role === "super_admin" || !session.user?.id) return NextResponse.json({ error: say("assistant.organisersOnly") }, { status: 403 })

  // By account, the person answering (audit A3); by address too, wider, for an office behind one address.
  const byAddress = await rateLimit(getClientIp(req), "mcp_consent", MCP_LIMITS.consentPerAddress, 60_000)
  const limit = byAddress.ok ? await rateLimit(session.user.id, "mcp_consent_account", MCP_LIMITS.consentPerAccount, 60_000) : byAddress
  if (!limit.ok) return NextResponse.json({ error: say("assistant.tooMany") }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } })

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: common("invalidDemand") }, { status: 400 })

  // A first look, for a clear answer before the client is fetched. Decided again, under lock, when
  // the grant is written (createAuthorizationCode, audit A4).
  const [account, org, globallyEnabled] = await Promise.all([
    prisma.adminUser.findUnique({ where: { id: session.user.id }, select: { id: true, isActive: true, organizationId: true, sessionVersion: true } }),
    prisma.organization.findUnique({ where: { id: organizationId }, select: { mcpEnabled: true, mcpPersonalDataAllowed: true } }),
    mcpGloballyEnabled(),
  ])
  if (!globallyEnabled || !org?.mcpEnabled) return NextResponse.json({ error: say("assistant.off") }, { status: 403 })
  if (!account?.isActive || account.organizationId !== organizationId) return NextResponse.json({ error: say("assistant.account") }, { status: 403 })

  const e = mcpEndpoints()
  const check = await checkAuthorizeRequest(parsed.data.params, e.resource, e.issuer)
  if (check.kind === "show-error") return NextResponse.json({ error: check.message }, { status: 400 })
  if (check.kind === "redirect") return NextResponse.json({ redirectTo: check.to })

  if (parsed.data.decision === "deny") {
    return NextResponse.json({ redirectTo: authorizationRedirect(check.redirectUri, { error: "access_denied", error_description: "The organiser refused", state: check.state, iss: e.issuer }) })
  }

  // Contacts and answers only when the owner allows them: filtered again, under lock, in createAuthorizationCode.
  const noScope = () => NextResponse.json({ redirectTo: authorizationRedirect(check.redirectUri, { error: "invalid_scope", error_description: "No requested scope is allowed in this organisation", state: check.state, iss: e.issuer }) })
  const scopes = scopesAllowedByOrganisation(check.scopes, org.mcpPersonalDataAllowed)
  if (scopes.length === 0) return noScope()
  const consent = await createAuthorizationCode({
    adminUserId: account.id,
    organizationId,
    sessionVersion: account.sessionVersion,
    clientId: check.client.clientId,
    clientName: check.client.clientName,
    scopes,
    kept: parseScopes((parsed.data.kept ?? []).join(" ")),
    redirectUri: check.redirectUri,
    codeChallenge: check.codeChallenge,
    resource: check.resource,
  })
  if (!consent.ok) {
    // The owner, the operator or the account changed while the screen was open.
    if (consent.reason === "no_scope") return noScope()
    if (consent.reason === "closed") return NextResponse.json({ error: say("assistant.off") }, { status: 403 })
    return NextResponse.json({ error: say("assistant.account") }, { status: 403 })
  }
  // The answer carries a one-time code: never stored by a cache.
  return NextResponse.json({ redirectTo: authorizationRedirect(check.redirectUri, { code: consent.code, state: check.state, iss: e.issuer }) }, { headers: { "Cache-Control": "no-store" } })
}

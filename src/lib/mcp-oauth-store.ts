// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { randomUUID } from "node:crypto"
import { prisma } from "@/lib/prisma"
import { hasLevel } from "@/lib/permissions"
import { RETENTION_DAYS } from "@/lib/retention"
import { hashToken } from "@/lib/token-hash"
import { MCP_GLOBAL_SETTING_KEY, issuedSinceSwitch, parseMcpGlobalSwitch, type McpGlobalSwitch } from "@/lib/mcp-global-switch"
import {
  MCP_ACCESS_TTL_SECONDS,
  MCP_CODE_TTL_SECONDS,
  MCP_FAMILY_MAX_AGE_SECONDS,
  MCP_REFRESH_TTL_SECONDS,
  consentScopes,
  effectiveScopes,
  newSecret,
  scopesAllowedByOrganisation,
  parseScopes,
  sameResource,
  verifyPkceS256,
  type McpScope,
} from "@/lib/mcp-oauth"

/**
 * Storage of the organiser MCP connector's authorisation (#1742, lot 2): grants, one-time codes,
 * access and refresh tokens, all stored as SHA-256 only. Every check of a token reads the account,
 * its organisation and both switches again (`grantStillValid`): a token never outlives the
 * organiser's current rights.
 */

export { MCP_GLOBAL_SETTING_KEY }

/**
 * The platform-wide switch, set by the operator (src/lib/mcp-global-switch.ts): closed unless set,
 * and open only since a date. Codes and token families issued before that date are refused.
 */
export async function mcpGlobalSwitch(): Promise<McpGlobalSwitch> {
  const row = await prisma.platformSetting.findUnique({ where: { key: MCP_GLOBAL_SETTING_KEY }, select: { value: true } })
  return parseMcpGlobalSwitch(row?.value)
}

export async function mcpGloballyEnabled(): Promise<boolean> {
  return (await mcpGlobalSwitch()).open
}

export type GrantFacts = {
  organizationId: string
  sessionVersion: number
  adminUser: { isActive: boolean; role: string; organizationId: string | null; sessionVersion: number }
  organization: { active: boolean; mcpEnabled: boolean; suspendedAt: Date | null; mcpPersonalDataAllowed?: boolean }
}

/**
 * Whether a grant may still be used: connector open on the platform and for the organisation, the
 * organisation active and not suspended, the account active, still an organiser of that same organisation (owner or
 * organiser; never the super admin, a front-desk account or any other role), and its password
 * unchanged since the consent.
 */
export function grantStillValid(grant: GrantFacts, globallyEnabled: boolean): boolean {
  const u = grant.adminUser
  return globallyEnabled
    && grant.organization.mcpEnabled
    && grant.organization.active
    && grant.organization.suspendedAt === null
    && u.isActive
    && u.role !== "super_admin"
    && hasLevel(u.role, "organizer")
    && u.organizationId === grant.organizationId
    && u.sessionVersion === grant.sessionVersion
}

const grantFactsSelect = {
  organizationId: true,
  sessionVersion: true,
  adminUser: { select: { isActive: true, role: true, organizationId: true, sessionVersion: true } },
  organization: { select: { active: true, mcpEnabled: true, suspendedAt: true, mcpPersonalDataAllowed: true } },
} as const

const secondsFromNow = (seconds: number, now: Date) => new Date(now.getTime() + seconds * 1000)

export type ConsentInput = {
  adminUserId: string
  organizationId: string
  sessionVersion: number
  clientId: string
  clientName: string
  scopes: readonly McpScope[]
  /** Earlier scopes of this assistant that the consent screen showed as kept (see consentScopes). */
  kept?: readonly McpScope[]
  redirectUri: string
  codeChallenge: string
  resource: string
}

export type ConsentResult =
  | { ok: true; code: string; scopes: McpScope[] }
  | { ok: false; reason: "closed" | "account" | "no_scope" }

type LockedOrganisation = { active: boolean; mcpEnabled: boolean; mcpPersonalDataAllowed: boolean; suspendedAt: Date | null }

/**
 * Records the organiser's consent (one grant per account and client) and returns a one-time code.
 * A new consent for a grant that exists deletes its codes and tokens first: a token family issued
 * before (stolen, or from before a password change or a move to another organisation) must never
 * become valid again because the grant's facts match once more.
 *
 * Decided again inside the transaction (audit A4), with the organisation's row locked (`FOR SHARE`)
 * and the platform switch's row too: the owner's switches, the operator's switch, the
 * organisation's state and the account are read there, and contacts and answers are filtered
 * there. Every change of those rows (the owner's settings, a suspension, a deactivation, the
 * operator's switch) takes a write lock on the same row, so it waits for this consent to commit
 * and then deletes the grant it wrote, or this consent waits for it and sees it. A grant can
 * therefore never be written just after the deletion that should have removed it.
 */
export async function createAuthorizationCode(input: ConsentInput, now = new Date()): Promise<ConsentResult> {
  const code = newSecret("bvc")
  return prisma.$transaction(async (tx): Promise<ConsentResult> => {
    const [org] = await tx.$queryRaw<LockedOrganisation[]>`
      SELECT "active", "mcpEnabled", "mcpPersonalDataAllowed", "suspendedAt" FROM "Organization" WHERE "id" = ${input.organizationId} FOR SHARE`
    const [setting] = await tx.$queryRaw<{ value: unknown }[]>`
      SELECT "value" FROM "PlatformSetting" WHERE "key" = ${MCP_GLOBAL_SETTING_KEY} FOR SHARE`
    const account = await tx.adminUser.findUnique({ where: { id: input.adminUserId }, select: { isActive: true, role: true, organizationId: true, sessionVersion: true } })
    const sw = parseMcpGlobalSwitch(setting?.value)
    if (!org || !sw.open || !org.mcpEnabled || !org.active || org.suspendedAt !== null) return { ok: false, reason: "closed" }
    if (!account || !grantStillValid({ organizationId: input.organizationId, sessionVersion: input.sessionVersion, adminUser: account, organization: org }, true)) return { ok: false, reason: "account" }
    // The earlier grant, locked: a revocation running now either commits first (nothing is kept) or
    // waits for this consent and then deletes the grant it wrote.
    const [existing] = await tx.$queryRaw<{ id: string; scopes: string[] }[]>`
      SELECT "id", "scopes" FROM "McpGrant" WHERE "adminUserId" = ${input.adminUserId} AND "clientId" = ${input.clientId} FOR UPDATE`
    // Contacts and answers only when the owner allows them, as read under the lock: never recorded in the grant otherwise.
    const scopes = scopesAllowedByOrganisation(consentScopes(input.scopes, input.kept ?? [], existing?.scopes ?? []), org.mcpPersonalDataAllowed === true)
    if (scopes.length === 0) return { ok: false, reason: "no_scope" }

    if (existing) {
      await tx.mcpToken.deleteMany({ where: { grantId: existing.id } })
      await tx.mcpAuthCode.deleteMany({ where: { grantId: existing.id } })
    }
    const grant = await tx.mcpGrant.upsert({
      where: { adminUserId_clientId: { adminUserId: input.adminUserId, clientId: input.clientId } },
      create: { organizationId: input.organizationId, adminUserId: input.adminUserId, clientId: input.clientId, clientName: input.clientName, scopes: [...scopes], sessionVersion: input.sessionVersion },
      update: { organizationId: input.organizationId, clientName: input.clientName, scopes: [...scopes], sessionVersion: input.sessionVersion },
      select: { id: true },
    })
    await tx.mcpAuthCode.create({
      data: { codeHash: hashToken(code), grantId: grant.id, codeChallenge: input.codeChallenge, redirectUri: input.redirectUri, resource: input.resource, scopes: [...scopes], expiresAt: secondsFromNow(MCP_CODE_TTL_SECONDS, now) },
    })
    return { ok: true, code, scopes }
  })
}

/**
 * Deletes the connector's authorisations of an organisation, or of one account, with their codes
 * and tokens (cascade), in the caller's transaction (audit A4). Called by every transition that
 * makes them invalid: suspension and deactivation of the organisation, by the operator or for
 * inactivity. Refusing them at each call (`grantStillValid`) is not enough: they would work again
 * once the organisation is reactivated, without a new consent. Returns the number deleted.
 */
export async function revokeMcpAccess(tx: Pick<typeof prisma, "mcpGrant">, scope: { organizationId: string } | { adminUserId: string }): Promise<number> {
  const where = "organizationId" in scope ? { organizationId: scope.organizationId } : { adminUserId: scope.adminUserId }
  return (await tx.mcpGrant.deleteMany({ where })).count
}

export type TokenPair = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string }
export type TokenResult = { ok: true; tokens: TokenPair } | { ok: false; error: "invalid_grant" | "invalid_scope" | "invalid_target"; description: string }

const invalidGrant = (description: string): TokenResult => ({ ok: false, error: "invalid_grant", description })

type Db = Pick<typeof prisma, "mcpToken">

async function issuePair(db: Db, grantId: string, family: { id: string; createdAt: Date }, scopes: readonly McpScope[], resource: string, now: Date): Promise<TokenPair> {
  const access = newSecret("bva")
  const refresh = newSecret("bvr")
  const common = { grantId, family: family.id, familyCreatedAt: family.createdAt, scopes: [...scopes], resource }
  await db.mcpToken.createMany({
    data: [
      { ...common, tokenHash: hashToken(access), kind: "access", expiresAt: secondsFromNow(MCP_ACCESS_TTL_SECONDS, now) },
      { ...common, tokenHash: hashToken(refresh), kind: "refresh", expiresAt: secondsFromNow(MCP_REFRESH_TTL_SECONDS, now) },
    ],
  })
  return { access_token: access, token_type: "Bearer", expires_in: MCP_ACCESS_TTL_SECONDS, refresh_token: refresh, scope: scopes.join(" ") }
}

/**
 * Exchanges a one-time code for a token pair. The code is deleted first, whatever happens next, so
 * it can never be used twice. Client, redirect URI, resource and PKCE verifier must all match.
 */
export async function exchangeAuthorizationCode(
  input: { code: string; clientId: string; redirectUri: string; codeVerifier: string; resource: string | null },
  expectedResource: string,
  now = new Date(),
): Promise<TokenResult> {
  const codeHash = hashToken(input.code)
  const row = await prisma.mcpAuthCode.findUnique({ where: { codeHash }, include: { grant: { select: { id: true, clientId: true, scopes: true, ...grantFactsSelect } } } })
  if (!row) return invalidGrant("invalid or used code")
  // Single use: only the request that marks the code used may go on, and it records the family it
  // will issue. A replay means the code was intercepted (OAuth 2.1, 4.1.3): the tokens of the first
  // exchange are deleted too (audit E5). The row stays until it expires, then the daily cleanup
  // deletes it (pruneMcpAuthorisations).
  const family = randomUUID()
  const claimed = await prisma.mcpAuthCode.updateMany({ where: { codeHash, usedAt: null }, data: { usedAt: now, family } })
  if (claimed.count !== 1) {
    // Under the code's row lock, like the issuance below: a replay arriving before the first exchange
    // issued its pair clears the family, so that exchange issues nothing; one arriving after deletes
    // the pair (security review of 17 December 2026).
    await prisma.$transaction(async (tx) => {
      const used = await lockCodeFamily(tx, codeHash)
      if (!used) return
      await tx.mcpToken.deleteMany({ where: { family: used } })
      await tx.mcpAuthCode.updateMany({ where: { codeHash }, data: { family: null } })
    })
    return invalidGrant("invalid or used code")
  }
  if (row.expiresAt <= now) return invalidGrant("expired code")
  if (row.grant.clientId !== input.clientId) return invalidGrant("code issued to another client")
  if (row.redirectUri !== input.redirectUri) return invalidGrant("redirect_uri does not match")
  if (input.resource !== null && !sameResource(input.resource, row.resource)) return { ok: false, error: "invalid_target", description: "resource does not match" }
  if (!sameResource(row.resource, expectedResource)) return { ok: false, error: "invalid_target", description: "unknown resource" }
  if (!verifyPkceS256(input.codeVerifier, row.codeChallenge)) return invalidGrant("code_verifier does not match")
  if (!grantStillValid(row.grant, issuedSinceSwitch(row.createdAt, await mcpGlobalSwitch()))) return invalidGrant("authorisation no longer valid")
  const scopes = scopesAllowedByOrganisation(effectiveScopes(row.scopes, row.grant.scopes), row.grant.organization.mcpPersonalDataAllowed === true)
  if (scopes.length === 0) return { ok: false, error: "invalid_scope", description: "no scope left" }
  const tokens = await prisma.$transaction(async (tx) => {
    // A replay since the claim cleared the family: the code was intercepted, nothing is issued.
    if ((await lockCodeFamily(tx, codeHash)) !== family) return null
    return issuePair(tx, row.grant.id, { id: family, createdAt: now }, scopes, row.resource, now)
  })
  if (!tokens) return invalidGrant("invalid or used code")
  return { ok: true, tokens }
}

/** Locks a used code's row and gives the family it issued, or null once a replay revoked it. */
async function lockCodeFamily(tx: Pick<typeof prisma, "$queryRaw">, codeHash: string): Promise<string | null> {
  const rows = await tx.$queryRaw<{ family: string | null }[]>`SELECT "family" FROM "McpAuthCode" WHERE "codeHash" = ${codeHash} FOR UPDATE`
  return rows[0]?.family ?? null
}

/**
 * Exchanges a refresh token for a new pair of the same family. Single use: a second presentation of
 * a used refresh token deletes the whole family (stolen token or replay). A family ends after
 * MCP_FAMILY_MAX_AGE_SECONDS; the organiser consents again.
 */
export async function exchangeRefreshToken(
  input: { refreshToken: string; clientId: string; resource: string | null; scope: string | null },
  expectedResource: string,
  now = new Date(),
): Promise<TokenResult> {
  const tokenHash = hashToken(input.refreshToken)
  const row = await prisma.mcpToken.findUnique({ where: { tokenHash }, include: { grant: { select: { id: true, clientId: true, scopes: true, ...grantFactsSelect } } } })
  if (!row || row.kind !== "refresh") return invalidGrant("invalid refresh token")
  if (row.grant.clientId !== input.clientId) return invalidGrant("refresh token issued to another client")
  if (row.usedAt !== null) {
    await prisma.mcpToken.deleteMany({ where: { family: row.family } })
    return invalidGrant("refresh token already used: authorisation revoked")
  }
  if (row.expiresAt <= now) return invalidGrant("refresh token expired")
  if (now.getTime() - row.familyCreatedAt.getTime() > MCP_FAMILY_MAX_AGE_SECONDS * 1000) {
    await prisma.mcpToken.deleteMany({ where: { family: row.family } })
    return invalidGrant("authorisation too old: consent again")
  }
  if (input.resource !== null && !sameResource(input.resource, row.resource)) return { ok: false, error: "invalid_target", description: "resource does not match" }
  if (!sameResource(row.resource, expectedResource)) return { ok: false, error: "invalid_target", description: "unknown resource" }
  if (!grantStillValid(row.grant, issuedSinceSwitch(row.familyCreatedAt, await mcpGlobalSwitch()))) return invalidGrant("authorisation no longer valid")
  const allowed = scopesAllowedByOrganisation(effectiveScopes(row.scopes, row.grant.scopes), row.grant.organization.mcpPersonalDataAllowed === true)
  const asked = input.scope === null ? allowed : parseScopes(input.scope)
  if (asked.some((s) => !allowed.includes(s)) || asked.length === 0) return { ok: false, error: "invalid_scope", description: "scope wider than granted" }

  // Claim and issue in one transaction: a concurrent replay waits on the claimed row, then finds it
  // used and deletes the family, including the pair issued here, which is committed by then.
  const tokens = await prisma.$transaction(async (tx) => {
    const claimed = await tx.mcpToken.updateMany({ where: { tokenHash, usedAt: null }, data: { usedAt: now } })
    if (claimed.count !== 1) return null
    return issuePair(tx, row.grant.id, { id: row.family, createdAt: row.familyCreatedAt }, asked, row.resource, now)
  })
  if (!tokens) {
    await prisma.mcpToken.deleteMany({ where: { family: row.family } })
    return invalidGrant("refresh token already used: authorisation revoked")
  }
  // The used access tokens of the family stay valid until they expire: they are short-lived.
  return { ok: true, tokens }
}

export type McpAuth = {
  grantId: string
  organizationId: string
  adminUserId: string
  clientId: string
  scopes: McpScope[]
  expiresAt: Date
  /** The owner allows contacts and answers (Organization.mcpPersonalDataAllowed), read now. */
  personalDataAllowed: boolean
}

/** The authority behind an access token, or null: unknown, expired, for another resource, or no longer valid. */
export async function verifyMcpAccessToken(token: string, expectedResource: string, now = new Date()): Promise<McpAuth | null> {
  if (!/^bva_[A-Za-z0-9_-]{43}$/.test(token)) return null
  const row = await prisma.mcpToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { grant: { select: { id: true, clientId: true, scopes: true, adminUserId: true, lastUsedAt: true, ...grantFactsSelect } } },
  })
  if (!row || row.kind !== "access" || row.expiresAt <= now || !sameResource(row.resource, expectedResource)) return null
  // A family consented before the operator last switched the connector on is refused (audit A4).
  if (!grantStillValid(row.grant, issuedSinceSwitch(row.familyCreatedAt, await mcpGlobalSwitch()))) return null
  // Contacts and answers stop at once when the owner withdraws them, tokens already issued included.
  const scopes = scopesAllowedByOrganisation(effectiveScopes(row.scopes, row.grant.scopes), row.grant.organization.mcpPersonalDataAllowed === true)
  if (scopes.length === 0) return null
  if (!row.grant.lastUsedAt || now.getTime() - row.grant.lastUsedAt.getTime() > 5 * 60_000) {
    await prisma.mcpGrant.update({ where: { id: row.grant.id }, data: { lastUsedAt: now } })
  }
  return { grantId: row.grant.id, organizationId: row.grant.organizationId, adminUserId: row.grant.adminUserId, clientId: row.grant.clientId, scopes, expiresAt: row.expiresAt, personalDataAllowed: row.grant.organization.mcpPersonalDataAllowed === true }
}

/** RFC 7009: revokes a token's whole family when the token belongs to this client; silent otherwise. */
export async function revokeMcpToken(token: string, clientId: string): Promise<void> {
  const row = await prisma.mcpToken.findUnique({ where: { tokenHash: hashToken(token) }, select: { family: true, grant: { select: { clientId: true } } } })
  if (row && row.grant.clientId === clientId) await prisma.mcpToken.deleteMany({ where: { family: row.family } })
}

export type GrantSummary = { id: string; clientId: string; clientName: string; scopes: McpScope[]; createdAt: Date; lastUsedAt: Date | null; adminUserName: string }

/** The assistants connected in an organisation, most recently used first. */
export async function listMcpGrants(organizationId: string): Promise<GrantSummary[]> {
  const rows = await prisma.mcpGrant.findMany({
    where: { organizationId },
    orderBy: [{ lastUsedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    select: { id: true, clientId: true, clientName: true, scopes: true, createdAt: true, lastUsedAt: true, adminUser: { select: { name: true } } },
  })
  return rows.map((r) => ({ id: r.id, clientId: r.clientId, clientName: r.clientName, scopes: parseScopes(r.scopes.join(" ")), createdAt: r.createdAt, lastUsedAt: r.lastUsedAt, adminUserName: r.adminUser.name }))
}

/**
 * Removes contacts and answers from every grant of the organisation (the owner withdrew them):
 * allowing them again later does not bring them back without a new consent.
 */
export async function withdrawPersonalScopes(organizationId: string, db: Pick<typeof prisma, "mcpGrant"> = prisma): Promise<number> {
  const grants = await db.mcpGrant.findMany({ where: { organizationId }, select: { id: true, scopes: true } })
  let changed = 0
  for (const g of grants) {
    const kept = scopesAllowedByOrganisation(parseScopes(g.scopes.join(" ")), false)
    if (kept.length === g.scopes.length) continue
    await db.mcpGrant.update({ where: { id: g.id }, data: { scopes: kept } })
    changed++
  }
  return changed
}

/** Deletes a grant of this organisation, with its codes and tokens. Returns whether one was deleted. */
export async function revokeMcpGrant(grantId: string, organizationId: string): Promise<boolean> {
  const { count } = await prisma.mcpGrant.deleteMany({ where: { id: grantId, organizationId } })
  return count === 1
}

export type McpAccessEntry = { organizationId: string; adminUserId: string; clientId: string; method: string; tool?: string | null; itemCount?: number | null }

/**
 * Deletes what the connector no longer needs (daily cleanup): codes past their expiry, access tokens
 * past theirs, used refresh tokens past theirs, refresh-token families whose every token has
 * expired, and access log lines older than RETENTION_DAYS.mcpAccessLog (src/lib/retention.ts). An
 * unused refresh token goes only with its whole family, and a used one only once it has expired
 * (it can then only be refused as expired), so replay detection holds while any of the family's
 * refresh tokens can still be presented.
 */

export async function pruneMcpAuthorisations(now = new Date()): Promise<{ codes: number; tokens: number; logs: number; drafts: number; proposals: number }> {
  const codes = (await prisma.mcpAuthCode.deleteMany({ where: { expiresAt: { lt: now } } })).count
  const accessTokens = (await prisma.mcpToken.deleteMany({ where: { kind: "access", expiresAt: { lt: now } } })).count
  // A refresh token already used and past its own expiry (#1856): presented again it would only be
  // refused as expired, so it no longer guards anything, while the family keeps refreshing (one row
  // per refresh, about 4 300 over a family's 90 days at one refresh every 30 minutes).
  const usedExpired = (await prisma.mcpToken.deleteMany({ where: { kind: "refresh", usedAt: { not: null }, expiresAt: { lt: now } } })).count
  // A family none of whose refresh tokens is alive any more, in one statement: no list of the live
  // families read into memory and sent back as parameters, which grew with the active connectors.
  const deadFamilies = await prisma.$executeRaw`
    DELETE FROM "McpToken" t
    WHERE t.kind = 'refresh' AND t."expiresAt" < ${now}
      AND NOT EXISTS (SELECT 1 FROM "McpToken" l WHERE l.family = t.family AND l.kind = 'refresh' AND l."expiresAt" >= ${now})`
  const logs = (await prisma.mcpAccessLog.deleteMany({ where: { at: { lt: new Date(now.getTime() - RETENTION_DAYS.mcpAccessLog * 24 * 3600 * 1000) } } })).count
  // Message drafts not sent within RETENTION_DAYS.mcpMessageDraft (their expiresAt, set at creation).
  const drafts = (await prisma.mcpMessageDraft.deleteMany({ where: { expiresAt: { lt: now } } })).count
  // Event changes not applied within RETENTION_DAYS.mcpChangeProposal (lot 5a).
  const proposals = (await prisma.mcpChangeProposal.deleteMany({ where: { expiresAt: { lt: now } } })).count
  return { codes, tokens: accessTokens + usedExpired + deadFamilies, logs, drafts, proposals }
}

/**
 * Why a call with a valid token was refused (audit E3), stored in McpAccessLog.outcome; « ok » for
 * a served call. A probe of the tools a client has no right to, or a client over its rate limit,
 * leaves a trace. Requests refused before the token is read (no token, bad token, over the limit
 * per address) belong to no organisation and are not logged here.
 */
export type McpLogOutcome = "ok" | "rate_limited_grant" | "rate_limited_org" | "unknown_tool" | "insufficient_scope" | "personal_data_refused" | "daily_cap"

/**
 * Writes the log line of a refused call: no itemCount, so it takes nothing from the daily cap. Best
 * effort: the call is refused whether or not the line is written, so a failure is reported, never
 * thrown. The caller bounds how many it writes (MCP_LIMITS.refusalLogPerGrant).
 */
export async function logMcpRefusal(entry: McpAccessEntry, outcome: Exclude<McpLogOutcome, "ok">): Promise<void> {
  await prisma.mcpAccessLog.create({ data: { organizationId: entry.organizationId, adminUserId: entry.adminUserId, clientId: entry.clientId.slice(0, 500), method: entry.method.slice(0, 100), tool: entry.tool?.slice(0, 100) ?? null, itemCount: null, outcome }, select: { id: true } })
}

/** Writes one access log line and returns its id. Throws when it cannot: the caller refuses the call (fail-closed). */
export async function logMcpAccess(entry: McpAccessEntry): Promise<string> {
  const row = await prisma.mcpAccessLog.create({ data: { organizationId: entry.organizationId, adminUserId: entry.adminUserId, clientId: entry.clientId.slice(0, 500), method: entry.method.slice(0, 100), tool: entry.tool?.slice(0, 100) ?? null, itemCount: entry.itemCount ?? null }, select: { id: true } })
  return row.id
}

/**
 * Reserves `reserve` items of the organisation's daily cap and writes the call's log line, under a
 * transaction-scoped advisory lock on the organisation: parallel calls are counted one after the
 * other, so they cannot all pass a check made before any of them is counted. Null when the cap
 * would be passed. Throws when the log cannot be written (the caller refuses the call).
 */
export async function reserveMcpCall(entry: McpAccessEntry, reserve: number, cap: number, now = new Date()): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mcp-cap:${entry.organizationId}`}))`
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const used = (await tx.mcpAccessLog.aggregate({ where: { organizationId: entry.organizationId, at: { gte: start } }, _sum: { itemCount: true } }))._sum.itemCount ?? 0
    if (used + reserve > cap) return null
    const row = await tx.mcpAccessLog.create({ data: { organizationId: entry.organizationId, adminUserId: entry.adminUserId, clientId: entry.clientId.slice(0, 500), method: entry.method.slice(0, 100), tool: entry.tool?.slice(0, 100) ?? null, itemCount: reserve }, select: { id: true } })
    return row.id
  })
}

/** Records how many items a logged call returned (the daily cap counts them). */
export async function recordMcpItems(logId: string, itemCount: number): Promise<void> {
  await prisma.mcpAccessLog.update({ where: { id: logId }, data: { itemCount } })
}


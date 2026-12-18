import { createHash, randomBytes } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createMcpFakeDb } from "./mcp-fake-db"

const fake = createMcpFakeDb()
vi.mock("@/lib/prisma", () => ({ prisma: fake.db }))

const store = await import("../mcp-oauth-store")
const { MCP_ACCESS_TTL_SECONDS, MCP_FAMILY_MAX_AGE_SECONDS, MCP_REFRESH_TTL_SECONDS } = await import("../mcp-oauth")

const RESOURCE = "https://www.benevol.app/api/mcp"
const CLIENT = "https://claude.ai/oauth/mcp-oauth-client-metadata"
const REDIRECT = "https://claude.ai/api/mcp/auth_callback"

const pkce = () => {
  const verifier = randomBytes(32).toString("base64url")
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") }
}

function reset() {
  const s = fake.state
  s.globalEnabled = true
  s.globalSince = new Date(Date.UTC(2026, 0, 1))
  s.globalValue = null
  s.locks.length = 0
  s.logBroken = false
  s.users.clear(); s.orgs.clear(); s.grants.clear(); s.codes.clear(); s.tokens.clear(); s.logs.length = 0
  s.orgs.set("org-a", { id: "org-a", name: "Fête du village", active: true, mcpEnabled: true })
  s.orgs.set("org-b", { id: "org-b", name: "Autre association", active: true, mcpEnabled: true })
  s.users.set("u-a", { id: "u-a", name: "Léa Rochat", isActive: true, role: "organizer", organizationId: "org-a", sessionVersion: 3 })
  s.users.set("u-b", { id: "u-b", name: "Marc Favre", isActive: true, role: "admin", organizationId: "org-b", sessionVersion: 0 })
}
beforeEach(reset)

async function consent(scopes: ("read:events" | "read:registrations")[] = ["read:events"], user = "u-a", org = "org-a") {
  const p = pkce()
  const r = await store.createAuthorizationCode({ adminUserId: user, organizationId: org, sessionVersion: fake.state.users.get(user)!.sessionVersion, clientId: CLIENT, clientName: "Claude", scopes, redirectUri: REDIRECT, codeChallenge: p.challenge, resource: RESOURCE })
  if (!r.ok) throw new Error(`consent refused: ${r.reason}`)
  return { code: r.code, verifier: p.verifier }
}
const exchange = (code: string, verifier: string, over: Partial<{ clientId: string; redirectUri: string; resource: string | null }> = {}, now?: Date) =>
  store.exchangeAuthorizationCode({ code, clientId: CLIENT, redirectUri: REDIRECT, codeVerifier: verifier, resource: RESOURCE, ...over }, RESOURCE, now)
async function login(scopes: ("read:events" | "read:registrations")[] = ["read:events"]) {
  const { code, verifier } = await consent(scopes)
  const r = await exchange(code, verifier)
  if (!r.ok) throw new Error(r.description)
  return r.tokens
}

describe("authorisation code", () => {
  it("issues a token pair once, for the consented scopes", async () => {
    const t = await login(["read:events", "read:registrations"])
    expect(t.access_token).toMatch(/^bva_[A-Za-z0-9_-]{43}$/)
    expect(t.refresh_token).toMatch(/^bvr_/)
    expect(t.expires_in).toBe(MCP_ACCESS_TTL_SECONDS)
    expect(t.scope).toBe("read:events read:registrations")
  })

  it("stores codes and tokens as hashes only", async () => {
    const { code } = await consent()
    expect([...fake.state.codes.keys()].some((k) => k.includes(code))).toBe(false)
    expect(fake.state.codes.has(createHash("sha256").update(code).digest("hex"))).toBe(true)
  })

  it("refuses a code used twice, even with the right verifier", async () => {
    const { code, verifier } = await consent()
    expect((await exchange(code, verifier)).ok).toBe(true)
    expect(await exchange(code, verifier)).toMatchObject({ ok: false, error: "invalid_grant" })
  })

  it("a replay arriving between the first exchange's claim and its tokens leaves no usable token (review of 17 December 2026)", async () => {
    const { code, verifier } = await consent()
    const codes = fake.db.mcpAuthCode as { updateMany: (a: unknown) => Promise<{ count: number }> }
    const claim = codes.updateMany
    let replay: Awaited<ReturnType<typeof exchange>> | undefined
    codes.updateMany = async (args) => {
      const r = await claim(args)
      if (replay === undefined) { codes.updateMany = claim; replay = await exchange(code, verifier) }
      return r
    }
    try {
      const first = await exchange(code, verifier)
      expect(replay).toMatchObject({ ok: false, error: "invalid_grant" })
      expect(first).toMatchObject({ ok: false, error: "invalid_grant" })
      expect(fake.state.tokens.size).toBe(0)
    } finally {
      codes.updateMany = claim
    }
  })

  it("a replay after the first exchange deletes the pair it issued", async () => {
    const { code, verifier } = await consent()
    const first = await exchange(code, verifier)
    expect(first.ok).toBe(true)
    expect(fake.state.tokens.size).toBe(2)
    expect(await exchange(code, verifier)).toMatchObject({ ok: false, error: "invalid_grant" })
    expect(fake.state.tokens.size).toBe(0)
    if (first.ok) expect(await store.verifyMcpAccessToken(first.tokens.access_token, RESOURCE)).toBeNull()
  })

  it("burns the code on a failed attempt: a wrong verifier, then the right one, both fail", async () => {
    const { code, verifier } = await consent()
    expect((await exchange(code, pkce().verifier)).ok).toBe(false)
    expect((await exchange(code, verifier)).ok).toBe(false)
  })

  it("refuses another client, another redirect URI, another resource, an expired code", async () => {
    for (const over of [{ clientId: "https://evil.example/meta.json" }, { redirectUri: "https://claude.ai/api/mcp/other" }, { resource: "https://evil.example/mcp" }]) {
      const { code, verifier } = await consent()
      expect((await exchange(code, verifier, over)).ok, JSON.stringify(over)).toBe(false)
    }
    const { code, verifier } = await consent()
    expect((await exchange(code, verifier, {}, new Date(Date.now() + 61_000))).ok).toBe(false)
  })

  it("refuses when rights changed between consent and exchange", async () => {
    const { code, verifier } = await consent()
    fake.state.orgs.get("org-a")!.mcpEnabled = false
    expect((await exchange(code, verifier)).ok).toBe(false)
  })
})

describe("access token", () => {
  it("gives the organisation and scopes of the grant", async () => {
    const t = await login(["read:events", "read:registrations"])
    const auth = await store.verifyMcpAccessToken(t.access_token, RESOURCE)
    expect(auth).toMatchObject({ organizationId: "org-a", adminUserId: "u-a", clientId: CLIENT, scopes: ["read:events", "read:registrations"] })
  })

  it("is refused for another resource, expired, malformed or a refresh token", async () => {
    const t = await login()
    expect(await store.verifyMcpAccessToken(t.access_token, "https://evil.example/api/mcp")).toBeNull()
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE, new Date(Date.now() + (MCP_ACCESS_TTL_SECONDS + 1) * 1000))).toBeNull()
    expect(await store.verifyMcpAccessToken("bva_short", RESOURCE)).toBeNull()
    expect(await store.verifyMcpAccessToken(t.refresh_token, RESOURCE)).toBeNull()
  })

  it.each([
    ["the platform switch is off", () => { fake.state.globalEnabled = false }],
    ["the organisation switch is off", () => { fake.state.orgs.get("org-a")!.mcpEnabled = false }],
    ["the organisation is deactivated", () => { fake.state.orgs.get("org-a")!.active = false }],
    ["the account is deactivated", () => { fake.state.users.get("u-a")!.isActive = false }],
    ["the account became front desk", () => { fake.state.users.get("u-a")!.role = "front_desk" }],
    ["the account became super admin", () => { fake.state.users.get("u-a")!.role = "super_admin" }],
    ["the account moved to another organisation", () => { fake.state.users.get("u-a")!.organizationId = "org-b" }],
    ["the password was changed", () => { fake.state.users.get("u-a")!.sessionVersion = 4 }],
  ])("is refused at once when %s", async (_label, change) => {
    const t = await login()
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).not.toBeNull()
    change()
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).toBeNull()
  })

  it("is refused once the organiser consents again, even with fewer scopes", async () => {
    const t = await login(["read:events", "read:registrations"])
    await consent(["read:events"])
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).toBeNull()
  })

  it("dies with its grant", async () => {
    const t = await login()
    const grantId = [...fake.state.grants.keys()][0]
    expect(await store.revokeMcpGrant(grantId, "org-b")).toBe(false)
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).not.toBeNull()
    expect(await store.revokeMcpGrant(grantId, "org-a")).toBe(true)
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).toBeNull()
  })
})

describe("refresh token", () => {
  const refresh = (token: string, over: Partial<{ clientId: string; resource: string | null; scope: string | null }> = {}, now?: Date) =>
    store.exchangeRefreshToken({ refreshToken: token, clientId: CLIENT, resource: RESOURCE, scope: null, ...over }, RESOURCE, now)

  it("rotates: a new pair, and the old refresh token is spent", async () => {
    const t = await login()
    const r = await refresh(t.refresh_token)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.tokens.refresh_token).not.toBe(t.refresh_token)
  })

  it("replay of a spent refresh token revokes the whole family", async () => {
    const t = await login()
    const r = await refresh(t.refresh_token)
    if (!r.ok) throw new Error("rotation failed")
    expect(await refresh(t.refresh_token)).toMatchObject({ ok: false, error: "invalid_grant" })
    expect(await store.verifyMcpAccessToken(r.tokens.access_token, RESOURCE)).toBeNull()
    expect((await refresh(r.tokens.refresh_token)).ok).toBe(false)
  })

  it("refuses another client and a wider scope; allows a narrower one", async () => {
    const t = await login(["read:events", "read:registrations"])
    expect((await refresh(t.refresh_token, { clientId: "https://evil.example/m" })).ok).toBe(false)
    const t2 = await login(["read:events"])
    expect(await refresh(t2.refresh_token, { scope: "read:events read:contacts" })).toMatchObject({ ok: false, error: "invalid_scope" })
    const t3 = await login(["read:events", "read:registrations"])
    const narrow = await refresh(t3.refresh_token, { scope: "read:events" })
    expect(narrow.ok && narrow.tokens.scope).toBe("read:events")
  })

  it("expires, and a family ends after its maximum age", async () => {
    const t = await login()
    expect((await refresh(t.refresh_token, {}, new Date(Date.now() + (MCP_REFRESH_TTL_SECONDS + 1) * 1000))).ok).toBe(false)
    const t2 = await login()
    fake.ageAll((MCP_FAMILY_MAX_AGE_SECONDS + 1) * 1000)
    expect(await refresh(t2.refresh_token)).toMatchObject({ ok: false, description: expect.stringContaining("consent again") })
  })

  it("is refused when the organiser lost their rights", async () => {
    const t = await login()
    fake.state.users.get("u-a")!.isActive = false
    expect((await refresh(t.refresh_token)).ok).toBe(false)
  })

  it("revocation (RFC 7009) by its own client kills the family; by another client, nothing", async () => {
    const t = await login()
    await store.revokeMcpToken(t.access_token, "https://evil.example/m")
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).not.toBeNull()
    await store.revokeMcpToken(t.refresh_token, CLIENT)
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).toBeNull()
  })
})

describe("security review fixes (#1742)", () => {
  it("a new consent never revives an old token family (password changed, then consented again)", async () => {
    const old = await login()
    fake.state.users.get("u-a")!.sessionVersion = 4
    expect(await store.verifyMcpAccessToken(old.access_token, RESOURCE)).toBeNull()
    await consent()
    expect(await store.verifyMcpAccessToken(old.access_token, RESOURCE)).toBeNull()
    expect((await store.exchangeRefreshToken({ refreshToken: old.refresh_token, clientId: CLIENT, resource: RESOURCE, scope: null }, RESOURCE)).ok).toBe(false)
  })

  it("a new consent deletes the grant's pending codes too", async () => {
    const first = await consent()
    await consent()
    expect((await exchange(first.code, first.verifier)).ok).toBe(false)
  })

  it("a suspended organisation is refused even while still marked active", async () => {
    const t = await login()
    fake.state.orgs.get("org-a")!.suspendedAt = new Date()
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).toBeNull()
  })

  it("a used refresh token presented again revokes the family before any other check", async () => {
    const t = await login()
    const r = await store.exchangeRefreshToken({ refreshToken: t.refresh_token, clientId: CLIENT, resource: RESOURCE, scope: null }, RESOURCE)
    if (!r.ok) throw new Error("rotation failed")
    // Even with a wider scope that would fail its own check, the replay is caught and kills the family.
    expect((await store.exchangeRefreshToken({ refreshToken: t.refresh_token, clientId: CLIENT, resource: RESOURCE, scope: "read:contacts" }, RESOURCE)).ok).toBe(false)
    expect(await store.verifyMcpAccessToken(r.tokens.access_token, RESOURCE)).toBeNull()
  })

  it("prunes expired codes and access tokens, dead families only, and old log lines", async () => {
    await consent(["read:events"], "u-b", "org-b") // a code never exchanged
    const live = await login()
    const later = new Date(Date.now() + 2 * 3600 * 1000)
    fake.state.logs.push({ at: new Date(Date.now() - 400 * 24 * 3600 * 1000), organizationId: "org-a" }, { at: new Date(), organizationId: "org-a" })
    const pruned = await store.pruneMcpAuthorisations(later)
    expect(pruned.codes).toBeGreaterThanOrEqual(1)
    expect(pruned.logs).toBe(1)
    // The live family's refresh token is kept: it can still be presented, and its replay detected.
    expect([...fake.state.tokens.values()].some((x) => x.kind === "refresh")).toBe(true)
    expect([...fake.state.tokens.values()].some((x) => x.kind === "access")).toBe(false)
    void live
  })
  it("deletes the message drafts no one sent before they expired, and keeps the others (lot 4)", async () => {
    const now = new Date()
    fake.state.drafts.push({ id: "old", organizationId: "org-a", expiresAt: new Date(now.getTime() - 1000) }, { id: "live", organizationId: "org-a", expiresAt: new Date(now.getTime() + 3600_000) })
    expect((await store.pruneMcpAuthorisations(now)).drafts).toBe(1)
    expect(fake.state.drafts.map((d) => d.id)).toEqual(["live"])
  })
  it("deletes the event changes no one applied before they expired, and keeps the others (lot 5a)", async () => {
    const now = new Date()
    fake.state.proposals.push({ id: "old", organizationId: "org-a", expiresAt: new Date(now.getTime() - 1000) }, { id: "live", organizationId: "org-a", expiresAt: new Date(now.getTime() + 3600_000) })
    expect((await store.pruneMcpAuthorisations(now)).proposals).toBe(1)
    expect(fake.state.proposals.map((d) => d.id)).toEqual(["live"])
  })
})

describe("grants and access log", () => {
  it("keeps one grant per account and client, replaced on a new consent", async () => {
    await consent(["read:events"])
    await consent(["read:events", "read:registrations"])
    expect(fake.state.grants.size).toBe(1)
    expect([...fake.state.grants.values()][0].scopes).toEqual(["read:events", "read:registrations"])
  })

  it("lists an organisation's grants only", async () => {
    await consent(["read:events"], "u-a", "org-a")
    await consent(["read:events"], "u-b", "org-b")
    const listed = await store.listMcpGrants("org-a")
    expect(listed.map((g) => g.adminUserName)).toEqual(["Léa Rochat"])
  })

  it("throws when the access log cannot be written", async () => {
    fake.state.logBroken = true
    await expect(store.logMcpAccess({ organizationId: "org-a", adminUserId: "u-a", clientId: CLIENT, method: "tools/call", tool: "get_connection" })).rejects.toThrow()
  })
})

describe("grantStillValid", () => {
  const base = { organizationId: "org-a", sessionVersion: 1, adminUser: { isActive: true, role: "admin", organizationId: "org-a", sessionVersion: 1 }, organization: { active: true, mcpEnabled: true, suspendedAt: null } }
  it("accepts an owner and an organiser, refuses everything else", () => {
    expect(store.grantStillValid(base, true)).toBe(true)
    expect(store.grantStillValid({ ...base, adminUser: { ...base.adminUser, role: "organizer" } }, true)).toBe(true)
    expect(store.grantStillValid(base, false)).toBe(false)
    expect(store.grantStillValid({ ...base, adminUser: { ...base.adminUser, role: "viewer" } }, true)).toBe(false)
  })
})

// Audit A4: an authorisation made invalid by the operator's switch never comes back by itself.
describe("operator's platform switch (since)", () => {
  const refresh = (t: { refresh_token: string }) => store.exchangeRefreshToken({ refreshToken: t.refresh_token, clientId: CLIENT, resource: RESOURCE, scope: null }, RESOURCE)

  it("switched off then on: an older token family stays refused, a new consent works", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      const t0 = new Date("2026-12-16T10:00:00.000Z")
      vi.setSystemTime(t0)
      const old = await login()
      // Off, then on an hour later: the stored value now carries the time it was switched on.
      fake.state.globalEnabled = false
      expect(await store.verifyMcpAccessToken(old.access_token, RESOURCE)).toBeNull()
      vi.setSystemTime(new Date(t0.getTime() + 3600_000))
      fake.state.globalEnabled = true
      fake.state.globalSince = new Date()
      expect(await store.verifyMcpAccessToken(old.access_token, RESOURCE)).toBeNull()
      expect(await refresh(old)).toMatchObject({ ok: false, error: "invalid_grant" })
      const fresh = await login()
      expect(await store.verifyMcpAccessToken(fresh.access_token, RESOURCE)).not.toBeNull()
      expect((await refresh(fresh)).ok).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it("a code issued before the switch was turned on again is refused", async () => {
    const { code, verifier } = await consent()
    fake.state.globalSince = new Date(Date.now() + 1000)
    expect(await exchange(code, verifier)).toMatchObject({ ok: false, error: "invalid_grant" })
  })

  it("a stored value without a date closes the connector instead of reviving old tokens", async () => {
    const t = await login()
    fake.state.globalValue = { enabled: true }
    expect(await store.mcpGloballyEnabled()).toBe(false)
    expect(await store.verifyMcpAccessToken(t.access_token, RESOURCE)).toBeNull()
  })
})

describe("revokeMcpAccess", () => {
  it("deletes an organisation's grants with their tokens, and nothing of another organisation", async () => {
    const a = await login()
    const { code, verifier } = await consent(["read:events"], "u-b", "org-b")
    const b = await exchange(code, verifier)
    if (!b.ok) throw new Error(b.description)
    expect(await store.revokeMcpAccess(fake.db as never, { organizationId: "org-a" })).toBe(1)
    expect([...fake.state.grants.values()].map((g) => g.organizationId)).toEqual(["org-b"])
    expect(await store.verifyMcpAccessToken(a.access_token, RESOURCE)).toBeNull()
    expect(await store.verifyMcpAccessToken(b.tokens.access_token, RESOURCE)).not.toBeNull()
    // Reactivating the organisation later brings nothing back: only org-b's pair is left.
    expect(fake.state.tokens.size).toBe(2)
  })

  it("deletes one account's grants only", async () => {
    await login()
    fake.state.users.set("u-a2", { id: "u-a2", name: "Paul Meier", isActive: true, role: "organizer", organizationId: "org-a", sessionVersion: 0 })
    await consent(["read:events"], "u-a2")
    expect(await store.revokeMcpAccess(fake.db as never, { adminUserId: "u-a" })).toBe(1)
    expect([...fake.state.grants.values()].map((g) => g.adminUserId)).toEqual(["u-a2"])
  })
})

// Audit A4, the race: the consent decides again inside its transaction, under the row locks.
describe("consent decided under lock", () => {
  const input = (over: Partial<Parameters<typeof store.createAuthorizationCode>[0]> = {}) => ({ adminUserId: "u-a", organizationId: "org-a", sessionVersion: 3, clientId: CLIENT, clientName: "Claude", scopes: ["read:events"] as ("read:events" | "read:contacts")[], redirectUri: REDIRECT, codeChallenge: pkce().challenge, resource: RESOURCE, ...over })

  it("locks the organisation's row and the switch's row before writing", async () => {
    expect((await store.createAuthorizationCode(input())).ok).toBe(true)
    expect(fake.state.locks).toEqual([
      expect.stringMatching(/FROM "Organization" WHERE "id" = \? FOR SHARE$/),
      expect.stringMatching(/FROM "PlatformSetting" WHERE "key" = \? FOR SHARE$/),
      expect.stringMatching(/FROM "McpGrant" WHERE "adminUserId" = \? AND "clientId" = \? FOR UPDATE$/),
    ])
  })

  it.each([
    ["the owner switched the organisation off", () => { fake.state.orgs.get("org-a")!.mcpEnabled = false }, "closed"],
    ["the operator switched the connector off", () => { fake.state.globalEnabled = false }, "closed"],
    ["the organisation was suspended", () => { fake.state.orgs.get("org-a")!.suspendedAt = new Date() }, "closed"],
    ["the organisation was deactivated", () => { fake.state.orgs.get("org-a")!.active = false }, "closed"],
    ["the account was deactivated", () => { fake.state.users.get("u-a")!.isActive = false }, "account"],
    ["the password changed", () => { fake.state.users.get("u-a")!.sessionVersion = 4 }, "account"],
  ])("writes nothing when %s since the screen was read", async (_label, change, reason) => {
    change()
    expect(await store.createAuthorizationCode(input())).toEqual({ ok: false, reason })
    expect(fake.state.grants.size).toBe(0)
    expect(fake.state.codes.size).toBe(0)
  })

  it("filters contacts and answers as the owner allows them now, not as the screen read it", async () => {
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = false
    const r = await store.createAuthorizationCode(input({ scopes: ["read:events", "read:contacts"] }))
    expect(r).toMatchObject({ ok: true, scopes: ["read:events"] })
    expect([...fake.state.grants.values()][0].scopes).toEqual(["read:events"])
    expect(await store.createAuthorizationCode(input({ scopes: ["read:contacts"] }))).toEqual({ ok: false, reason: "no_scope" })
  })
})

// Staging trial, 17 December 2026: Claude Code asks only for the scope of the challenge it met, so a
// new consent replaced the grant's rights and silently dropped the ones given before.
describe("consent again for the same assistant", () => {
  const input = (over: Partial<Parameters<typeof store.createAuthorizationCode>[0]> = {}) => ({ adminUserId: "u-a", organizationId: "org-a", sessionVersion: 3, clientId: CLIENT, clientName: "Claude", scopes: ["read:events"] as ("read:events" | "read:registrations" | "read:answers" | "draft:messages")[], redirectUri: REDIRECT, codeChallenge: pkce().challenge, resource: RESOURCE, ...over })
  const grantScopes = () => [...fake.state.grants.values()][0].scopes

  it("keeps the earlier rights the screen showed, and the token says so", async () => {
    expect((await store.createAuthorizationCode(input({ scopes: ["read:events", "read:registrations", "draft:messages"] }))).ok).toBe(true)
    const r = await store.createAuthorizationCode(input({ scopes: ["read:events"], kept: ["read:registrations", "draft:messages"] }))
    expect(r).toMatchObject({ ok: true, scopes: ["read:events", "read:registrations", "draft:messages"] })
    expect(grantScopes()).toEqual(["read:events", "read:registrations", "draft:messages"])
    expect(fake.state.grants.size).toBe(1)
  })

  it("replaces the rights when the screen showed none kept (the earlier behaviour, now explicit)", async () => {
    await store.createAuthorizationCode(input({ scopes: ["read:events", "draft:messages"] }))
    expect((await store.createAuthorizationCode(input({ scopes: ["read:events"] }))).ok).toBe(true)
    expect(grantScopes()).toEqual(["read:events"])
  })

  it("never adds a kept right the grant no longer holds: a revocation in between keeps nothing", async () => {
    await store.createAuthorizationCode(input({ scopes: ["read:events", "draft:messages"] }))
    fake.state.grants.clear()
    const r = await store.createAuthorizationCode(input({ scopes: ["read:events"], kept: ["draft:messages"] }))
    expect(r).toMatchObject({ ok: true, scopes: ["read:events"] })
  })

  it("never adds a right the grant holds but the screen did not show", async () => {
    await store.createAuthorizationCode(input({ scopes: ["read:events", "read:registrations", "draft:messages"] }))
    const r = await store.createAuthorizationCode(input({ scopes: ["read:events"], kept: ["draft:messages"] }))
    expect(r).toMatchObject({ ok: true, scopes: ["read:events", "draft:messages"] })
  })

  it("drops a kept personal-data right when the owner no longer allows it", async () => {
    await store.createAuthorizationCode(input({ scopes: ["read:events", "read:answers"] }))
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = false
    const r = await store.createAuthorizationCode(input({ scopes: ["read:events"], kept: ["read:answers"] }))
    expect(r).toMatchObject({ ok: true, scopes: ["read:events"] })
  })

  it("keeps nothing from another organiser's grant for the same assistant", async () => {
    fake.state.users.set("u-a2", { id: "u-a2", name: "Noé Berset", isActive: true, role: "organizer", organizationId: "org-a", sessionVersion: 0 })
    await store.createAuthorizationCode(input({ adminUserId: "u-a2", sessionVersion: 0, scopes: ["read:events", "draft:messages"] }))
    const r = await store.createAuthorizationCode(input({ scopes: ["read:events"], kept: ["draft:messages"] }))
    expect(r).toMatchObject({ ok: true, scopes: ["read:events"] })
  })
})

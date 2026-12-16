/**
 * The organiser MCP connector's routes (#1742, lot 2): discovery, token, revocation, the protected
 * MCP endpoint, the consent and the organisation's settings. Database: an in-memory stand-in of
 * the connector's models (src/lib/__tests__/mcp-fake-db.ts). Cross-tenant cases at the end.
 */
import { createHash, randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createMcpFakeDb } from "@/lib/__tests__/mcp-fake-db"

const fake = createMcpFakeDb()
const extraDb = {
  organization: {
    // A copy, as Prisma returns: a later update must not change a row already read.
    findUnique: async ({ where }: { where: { id: string } }) => { const o = fake.state.orgs.get(where.id); return o ? { ...o } : null },
    update: async ({ where, data }: { where: { id: string }; data: { mcpEnabled: boolean } }) => Object.assign(fake.state.orgs.get(where.id)!, data),
  },
}
vi.mock("@/lib/prisma", () => ({ prisma: { ...fake.db, organization: extraDb.organization, $transaction: async (fn: (tx: unknown) => unknown) => fn({ ...fake.db, organization: extraDb.organization }) } }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit: vi.fn(async () => ({ ok: true, remaining: 10, retryAfter: 0 })), getClientIp: () => "203.0.113.9" }))
vi.mock("@/lib/report-error", () => ({ reportError: () => () => undefined }))
const logOrgEvent = vi.fn(async () => "log-1")
vi.mock("@/lib/org-log", () => ({ logOrgEvent, adminActor: () => ({ type: "admin", id: "actor" }) }))

const session = { current: null as null | { level: "owner" | "organizer"; user: { id: string; role: string }; organizationId: string } }
vi.mock("@/lib/auth-guard", () => ({
  requireOrgSession: async (level: "owner" | "organizer" = "organizer") => {
    const s = session.current
    if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    if (level === "owner" && s.level !== "owner") return NextResponse.json({ error: "owner only" }, { status: 403 })
    return { session: { user: s.user }, organizationId: s.organizationId }
  },
}))
const CLIENT = "https://claude.ai/oauth/mcp-oauth-client-metadata"
const REDIRECT = "https://claude.ai/api/mcp/auth_callback"
vi.mock("@/lib/mcp-client-metadata", async (orig) => {
  const real = await orig<typeof import("@/lib/mcp-client-metadata")>()
  return {
    ...real,
    resolveMcpClient: async (id: string) => {
      if (id !== CLIENT) throw new real.McpClientError("unknown client")
      return { clientId: CLIENT, clientName: "Claude", redirectUris: [REDIRECT] }
    },
  }
})

vi.mock("@/lib/prisma-org", async () => {
  const { fakeOrgClient } = await import("@/lib/__tests__/mcp-fake-org-client")
  return { getOrgClient: (id: string) => fakeOrgClient(id) }
})

const BASE = "https://www.benevol.app"
const RESOURCE = `${BASE}/api/mcp`
const store = await import("@/lib/mcp-oauth-store")
const { seedFixtures } = await import("@/lib/__tests__/mcp-fake-org-client")
const { MCP_DAILY_ITEM_CAP } = await import("@/lib/mcp-organiser-tools")
const tokenRoute = await import("@/app/api/oauth/token/route")
const revokeRoute = await import("@/app/api/oauth/revoke/route")
const mcpRoute = await import("@/app/api/mcp/route")
const prmRoute = await import("@/app/.well-known/oauth-protected-resource/api/mcp/route")
const asRoute = await import("@/app/.well-known/oauth-authorization-server/route")
const consentRoute = await import("@/app/api/admin/mcp/consent/route")
const settingsRoute = await import("@/app/api/admin/mcp/settings/route")
const grantRoute = await import("@/app/api/admin/mcp/grants/[id]/route")

const HOST = "www.benevol.app"
const pkce = () => {
  const verifier = randomBytes(32).toString("base64url")
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") }
}
const form = (path: string, body: Record<string, string>, headers: Record<string, string> = {}) =>
  new Request(`${BASE}${path}`, { method: "POST", headers: { host: HOST, "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(body).toString() })
const mcp = (token: string | null, message: unknown, headers: Record<string, string> = {}, path = "/api/mcp") =>
  mcpRoute.POST(new Request(`${BASE}${path}`, { method: "POST", headers: { host: HOST, "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: JSON.stringify(message) }))
const call = (name: string, args: Record<string, unknown> = {}) => ({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })
const result = async (res: Response) => JSON.parse((await res.json()).result.content[0].text)

async function codeFor(scopes: ("read:events" | "read:registrations" | "read:contacts")[] = ["read:events"], user = "u-a", org = "org-a") {
  const p = pkce()
  const code = await store.createAuthorizationCode({ adminUserId: user, organizationId: org, sessionVersion: 0, clientId: CLIENT, clientName: "Claude", scopes, redirectUri: REDIRECT, codeChallenge: p.challenge, resource: RESOURCE })
  return { code, verifier: p.verifier }
}
async function tokens(scopes: ("read:events" | "read:registrations" | "read:contacts")[] = ["read:events"], user = "u-a", org = "org-a") {
  const { code, verifier } = await codeFor(scopes, user, org)
  const res = await tokenRoute.POST(form("/api/oauth/token", { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: REDIRECT, client_id: CLIENT, resource: RESOURCE }))
  expect(res.status).toBe(200)
  return res.json() as Promise<{ access_token: string; refresh_token: string; scope: string }>
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", BASE)
  const s = fake.state
  s.globalEnabled = true; s.logBroken = false; s.openBeta = ["aiAssistants"]
  s.users.clear(); s.orgs.clear(); s.grants.clear(); s.codes.clear(); s.tokens.clear(); s.logs.length = 0
  s.orgs.set("org-a", { id: "org-a", name: "Fête du village", active: true, mcpEnabled: true })
  s.orgs.set("org-b", { id: "org-b", name: "Autre association", active: true, mcpEnabled: true })
  s.users.set("u-a", { id: "u-a", name: "Léa Rochat", isActive: true, role: "organizer", organizationId: "org-a", sessionVersion: 0 })
  s.users.set("u-a2", { id: "u-a2", name: "Paul Meier", isActive: true, role: "organizer", organizationId: "org-a", sessionVersion: 0 })
  s.users.set("u-b", { id: "u-b", name: "Marc Favre", isActive: true, role: "admin", organizationId: "org-b", sessionVersion: 0 })
  session.current = { level: "organizer", user: { id: "u-a", role: "organizer" }, organizationId: "org-a" }
  logOrgEvent.mockClear()
  seedFixtures()
})

describe("discovery", () => {
  it("publishes both metadata documents on the site's host", async () => {
    const prm = await (await prmRoute.GET(new Request(`${BASE}/x`, { headers: { host: HOST } }))).json()
    expect(prm).toMatchObject({ resource: RESOURCE, authorization_servers: [BASE] })
    const as = await (await asRoute.GET(new Request(`${BASE}/x`, { headers: { host: HOST } }))).json()
    expect(as).toMatchObject({ issuer: BASE, code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"], client_id_metadata_document_supported: true })
    expect(as.registration_endpoint).toBeUndefined()
    expect(as.scopes_supported).not.toContain("offline_access")
  })
  it("answers 404 everywhere while the connector is closed, or on an organisation's host", async () => {
    fake.state.globalEnabled = false
    expect((await prmRoute.GET(new Request(`${BASE}/x`, { headers: { host: HOST } }))).status).toBe(404)
    expect((await asRoute.GET(new Request(`${BASE}/x`, { headers: { host: HOST } }))).status).toBe(404)
    expect((await tokenRoute.POST(form("/api/oauth/token", { grant_type: "refresh_token" }))).status).toBe(404)
    expect((await mcp("bva_x", call("get_connection"))).status).toBe(404)
    fake.state.globalEnabled = true
    expect((await asRoute.GET(new Request(`${BASE}/x`, { headers: { host: "club.benevol.app", "x-org-slug": "club" } }))).status).toBe(404)
    expect((await asRoute.GET(new Request(`${BASE}/x`, { headers: { host: "evil.example" } }))).status).toBe(404)
  })
})

describe("token endpoint", () => {
  it("exchanges a code, then a refresh token, with no-store", async () => {
    const { code, verifier } = await codeFor()
    const res = await tokenRoute.POST(form("/api/oauth/token", { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: REDIRECT, client_id: CLIENT, resource: RESOURCE }))
    expect(res.headers.get("cache-control")).toBe("no-store")
    const t = await res.json()
    const r = await tokenRoute.POST(form("/api/oauth/token", { grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: CLIENT }))
    expect(r.status).toBe(200)
    expect((await tokenRoute.POST(form("/api/oauth/token", { grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: CLIENT }))).status).toBe(400)
  })
  it("refuses JSON bodies, repeated parameters, client secrets, unknown grants, missing fields", async () => {
    const json = new Request(`${BASE}/api/oauth/token`, { method: "POST", headers: { host: HOST, "content-type": "application/json" }, body: "{}" })
    expect((await tokenRoute.POST(json)).status).toBe(400)
    const twice = new Request(`${BASE}/api/oauth/token`, { method: "POST", headers: { host: HOST, "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=authorization_code&client_id=a&client_id=b" })
    expect((await (await tokenRoute.POST(twice)).json()).error).toBe("invalid_request")
    expect((await tokenRoute.POST(form("/api/oauth/token", { grant_type: "refresh_token", refresh_token: "x", client_id: CLIENT }, { authorization: "Basic eDp5" }))).status).toBe(401)
    expect((await (await tokenRoute.POST(form("/api/oauth/token", { grant_type: "client_credentials", client_id: CLIENT }))).json()).error).toBe("unsupported_grant_type")
    expect((await (await tokenRoute.POST(form("/api/oauth/token", { grant_type: "authorization_code", client_id: CLIENT }))).json()).error).toBe("invalid_request")
  })
  it("revocation answers 200 whatever the token, and kills the family of its own client", async () => {
    const t = await tokens()
    expect((await revokeRoute.POST(form("/api/oauth/revoke", { token: "unknown", client_id: CLIENT }))).status).toBe(200)
    expect((await revokeRoute.POST(form("/api/oauth/revoke", { token: t.refresh_token, client_id: CLIENT }))).status).toBe(200)
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(401)
  })
})

describe("MCP endpoint", () => {
  it("401 with the discovery challenge without a token, or with a bad one", async () => {
    const res = await mcp(null, { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })
    expect(res.status).toBe(401)
    expect(res.headers.get("www-authenticate")).toBe(`Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource/api/mcp", scope="read:events"`)
    expect((await mcp("bva_" + "x".repeat(43), call("get_connection"))).headers.get("www-authenticate")).toContain('error="invalid_token"')
  })
  it("refuses a token in the query string", async () => {
    const t = await tokens()
    expect((await mcp(t.access_token, call("get_connection"), {}, `/api/mcp?access_token=${t.access_token}`)).status).toBe(401)
  })
  it("answers a tool call within the organisation, and logs it without content", async () => {
    const t = await tokens()
    const res = await mcp(t.access_token, call("get_connection"))
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe("no-store")
    const text = JSON.parse((await res.json()).result.content[0].text)
    expect(text).toMatchObject({ organisation: "Fête du village", connectedAs: "Léa Rochat" })
    expect(fake.state.logs).toEqual([expect.objectContaining({ organizationId: "org-a", adminUserId: "u-a", clientId: CLIENT, method: "tools/call", tool: "get_connection" })])
    expect(JSON.stringify(fake.state.logs)).not.toContain("Fête du village")
  })
  it("offers the public documentation to explain how the app works, logged like any tool", async () => {
    const t = await tokens()
    const list = await (await mcp(t.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })).json()
    const names = list.result.tools.map((tool: { name: string }) => tool.name)
    expect(names).toEqual(expect.arrayContaining(["search_documentation", "read_page", "list_pages", "list_events"]))
    const res = await mcp(t.access_token, call("search_documentation", { query: "liste d'attente" }))
    expect(res.status).toBe(200)
    const hits = await result(res)
    expect(hits.some((h: { path: string }) => h.path === "/doc/liste-d-attente")).toBe(true)
    expect(fake.state.logs.at(-1)).toMatchObject({ organizationId: "org-a", tool: "search_documentation" })
  })
  it("403 insufficient_scope with the union of scopes when a tool needs more", async () => {
    const t = await tokens(["read:registrations"])
    const res = await mcp(t.access_token, call("get_connection"))
    expect(res.status).toBe(403)
    expect(res.headers.get("www-authenticate")).toContain('error="insufficient_scope", scope="read:registrations read:events"')
  })
  it("refuses an unknown tool, and inherited names, before logging anything", async () => {
    const t = await tokens()
    for (const name of ["delete_everything", "constructor", "toString", "__proto__"]) {
      const json = await (await mcp(t.access_token, call(name))).json()
      expect(json.error?.code, name).toBe(-32602)
    }
    expect(fake.state.logs).toHaveLength(0)
  })
  it("refuses a JSON-RPC batch, so a request is one call and one log line", async () => {
    const t = await tokens()
    const res = await mcp(t.access_token, Array.from({ length: 50 }, () => ({ jsonrpc: "2.0", id: 1, method: "tools/list" })))
    expect(res.status).toBe(400)
    expect(fake.state.logs).toHaveLength(0)
  })
  it("every tool the server registers has a declared scope", async () => {
    const { buildOrganiserMcpServer, TOOL_SCOPES } = await import("@/lib/mcp-organiser-server")
    const server = buildOrganiserMcpServer({ grantId: "g", organizationId: "org-a", adminUserId: "u-a", clientId: CLIENT, scopes: ["read:events"], expiresAt: new Date(), personalDataAllowed: false })
    const registered = Object.keys((server as unknown as { _registeredTools: Record<string, unknown> })._registeredTools)
    expect(registered.length).toBeGreaterThan(0)
    for (const name of registered) expect(Object.hasOwn(TOOL_SCOPES, name), name).toBe(true)
  })
  it("refuses an oversized body without reading it all", async () => {
    const t = await tokens()
    const big = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { pad: "x".repeat(70_000) } })
    expect((await mcp(t.access_token, JSON.parse(big))).status).toBe(413)
    const tokenRes = await tokenRoute.POST(form("/api/oauth/token", { grant_type: "refresh_token", refresh_token: "x".repeat(9000), client_id: CLIENT }))
    expect(tokenRes.status).toBe(413)
  })
  it("refuses the call when the access log cannot be written (fail-closed)", async () => {
    const t = await tokens()
    fake.state.logBroken = true
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(503)
  })
  it("cuts an existing token when the owner switches the organisation off", async () => {
    const t = await tokens()
    session.current = { level: "owner", user: { id: "u-a", role: "admin" }, organizationId: "org-a" }
    await settingsRoute.PATCH(new Request(`${BASE}/api/admin/mcp/settings`, { method: "PATCH", body: JSON.stringify({ enabled: false }) }))
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(401)
    expect(fake.state.grants.size).toBe(0)
  })
})

describe("consent", () => {
  const params = (over: Record<string, string> = {}) => ({ response_type: "code", client_id: CLIENT, redirect_uri: REDIRECT, code_challenge: pkce().challenge, code_challenge_method: "S256", scope: "read:events", state: "st", resource: RESOURCE, ...over })
  const post = (body: unknown) => consentRoute.POST(new Request(`${BASE}/api/admin/mcp/consent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }))

  it("allow: back to the client with a code, the state and the issuer", async () => {
    const res = await post({ decision: "allow", params: params() })
    const to = new URL((await res.json()).redirectTo)
    expect(to.origin + to.pathname).toBe(REDIRECT)
    expect(to.searchParams.get("code")).toMatch(/^bvc_/)
    expect(to.searchParams.get("state")).toBe("st")
    expect(to.searchParams.get("iss")).toBe(BASE)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect([...fake.state.grants.values()][0]).toMatchObject({ adminUserId: "u-a", organizationId: "org-a", scopes: ["read:events"] })
  })
  it("never records contacts or answers in a grant while the owner does not allow them", async () => {
    await post({ decision: "allow", params: params({ scope: "read:events read:contacts read:answers" }) })
    expect([...fake.state.grants.values()][0].scopes).toEqual(["read:events"])
    fake.state.grants.clear()
    const only = await (await post({ decision: "allow", params: params({ scope: "read:contacts" }) })).json()
    expect(new URL(only.redirectTo).searchParams.get("error")).toBe("invalid_scope")
    expect(fake.state.grants.size).toBe(0)
  })
  it("deny: access_denied, and nothing recorded", async () => {
    const to = new URL((await (await post({ decision: "deny", params: params() })).json()).redirectTo)
    expect(to.searchParams.get("error")).toBe("access_denied")
    expect(fake.state.grants.size).toBe(0)
  })
  it("refuses while the organisation has not switched it on", async () => {
    fake.state.orgs.get("org-a")!.mcpEnabled = false
    expect((await post({ decision: "allow", params: params() })).status).toBe(403)
  })
  it("refuses an unknown client or a foreign redirect URI with an error, never a redirect", async () => {
    for (const p of [params({ client_id: "https://evil.example/m" }), params({ redirect_uri: "https://evil.example/cb" })]) {
      const res = await post({ decision: "allow", params: p })
      expect(res.status).toBe(400)
      expect((await res.json()).redirectTo).toBeUndefined()
    }
    expect(fake.state.grants.size).toBe(0)
  })
  it("refuses the super admin and unknown fields", async () => {
    expect((await post({ decision: "allow", params: params(), extra: 1 })).status).toBe(400)
    session.current = { level: "owner", user: { id: "sa", role: "super_admin" }, organizationId: "org-a" }
    expect((await post({ decision: "allow", params: params() })).status).toBe(403)
  })
})

describe("settings and cross-tenant isolation", () => {
  const patch = (enabled: boolean) => settingsRoute.PATCH(new Request(`${BASE}/api/admin/mcp/settings`, { method: "PATCH", body: JSON.stringify({ enabled }) }))
  const revoke = (id: string) => grantRoute.DELETE(new Request(`${BASE}/api/admin/mcp/grants/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) })

  it("only an owner switches; switching off deletes the organisation's grants only, and is logged", async () => {
    await tokens(["read:events"], "u-a", "org-a")
    await tokens(["read:events"], "u-b", "org-b")
    expect((await patch(false)).status).toBe(403)
    session.current = { level: "owner", user: { id: "u-a", role: "admin" }, organizationId: "org-a" }
    expect(await (await patch(false)).json()).toEqual({ enabled: false, revokedGrants: 1 })
    expect([...fake.state.grants.values()].map((g) => g.organizationId)).toEqual(["org-b"])
    expect(logOrgEvent).toHaveBeenCalledWith(expect.objectContaining({ organizationId: "org-a", action: "organization.mcp_disabled" }))
  })
  it("switching on is a beta adoption: refused outside the beta, allowed once the organisation takes part", async () => {
    session.current = { level: "owner", user: { id: "u-a", role: "admin" }, organizationId: "org-a" }
    fake.state.orgs.get("org-a")!.mcpEnabled = false
    const refused = await patch(true)
    expect(refused.status).toBe(403)
    expect((await refused.json()).error).toContain("bêta")
    expect(fake.state.orgs.get("org-a")!.mcpEnabled).toBe(false)
    // Taking part, but the operator closed the capability: still refused.
    fake.state.orgs.get("org-a")!.betaOptInAt = new Date()
    fake.state.openBeta = []
    expect((await patch(true)).status).toBe(403)
    fake.state.openBeta = ["aiAssistants"]
    expect(await (await patch(true)).json()).toMatchObject({ enabled: true })
    expect(fake.state.orgs.get("org-a")!.mcpEnabled).toBe(true)
  })
  it("an organisation already on keeps its switches outside the beta: personal data, then off", async () => {
    session.current = { level: "owner", user: { id: "u-a", role: "admin" }, organizationId: "org-a" }
    fake.state.openBeta = []
    const body = (b: unknown) => settingsRoute.PATCH(new Request(`${BASE}/api/admin/mcp/settings`, { method: "PATCH", body: JSON.stringify(b) }))
    expect((await body({ personalData: true })).status).toBe(200)
    expect((await body({ enabled: true, personalData: false })).status).toBe(200)
    expect((await patch(false)).status).toBe(200)
    expect((await patch(true)).status).toBe(403)
  })
  it("another organisation's grant is not found; an organiser cannot revoke a colleague's; can revoke their own", async () => {
    await tokens(["read:events"], "u-b", "org-b")
    const foreign = [...fake.state.grants.values()][0].id
    expect((await revoke(foreign)).status).toBe(404)
    expect(fake.state.grants.has(foreign)).toBe(true)

    await tokens(["read:events"], "u-a2", "org-a")
    const colleague = [...fake.state.grants.values()].find((g) => g.adminUserId === "u-a2")!.id
    expect((await revoke(colleague)).status).toBe(403)

    await tokens(["read:events"], "u-a", "org-a")
    const own = [...fake.state.grants.values()].find((g) => g.adminUserId === "u-a")!.id
    expect((await revoke(own)).status).toBe(200)
    expect(fake.state.grants.has(own)).toBe(false)
  })
  it("a token of one organisation never reads another's", async () => {
    const t = await tokens(["read:events"], "u-b", "org-b")
    const text = JSON.parse((await (await mcp(t.access_token, call("get_connection"))).json()).result.content[0].text)
    expect(text.organisation).toBe("Autre association")
  })
})

describe("read tools (lot 3)", () => {
  it("lists events and staffing of the token's organisation, and counts the items in the log", async () => {
    const t = await tokens()
    const events = await result(await mcp(t.access_token, call("list_events", { includePast: true })))
    expect(events.items.map((e: { id: string }) => e.id)).toEqual(["ev-a1", "ev-a0"])
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "list_events", itemCount: 2 })
    const staffing = await result(await mcp(t.access_token, call("get_staffing", { eventId: "ev-a1" })))
    expect(staffing.totals.shifts).toBe(3)
  })
  it("another organisation's event is not found through the endpoint", async () => {
    const t = await tokens(["read:events", "read:registrations"])
    const json = await (await mcp(t.access_token, call("list_registrations", { eventId: "ev-b1" }))).json()
    expect(json.result.isError).toBe(true)
    expect(JSON.stringify(json)).not.toContain("Marc")
  })
  it("contacts need read:contacts: 403 step-up without it, when the organisation allows them", async () => {
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = true
    const t = await tokens(["read:events", "read:registrations"])
    const res = await mcp(t.access_token, call("get_registration_contacts", { eventId: "ev-a1" }))
    expect(res.status).toBe(403)
    expect(res.headers.get("www-authenticate")).toContain("read:contacts")
  })
  it("contacts are never granted while the owner does not allow personal data, and stop at once when withdrawn", async () => {
    const consented = await tokens(["read:events", "read:contacts"])
    expect((await store.verifyMcpAccessToken(consented.access_token, RESOURCE))?.scopes).toEqual(["read:events"])

    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = true
    const t = await tokens(["read:events", "read:contacts"])
    const contacts = await result(await mcp(t.access_token, call("get_registration_contacts", { eventId: "ev-a1" })))
    expect(contacts.items.length).toBe(3)

    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = false
    const refused = await mcp(t.access_token, call("get_registration_contacts", { eventId: "ev-a1" }))
    // Not a 403: consenting again could not help while the organisation does not allow it (no loop).
    expect(refused.status).toBe(200)
    expect((await refused.json()).error.code).toBe(-32001)
  })
  it("comments need read:answers, which needs the owner's permission too", async () => {
    const t = await tokens(["read:events", "read:registrations"])
    expect((await (await mcp(t.access_token, call("list_volunteer_comments", { eventId: "ev-a1" }))).json()).error.code).toBe(-32001)
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = true
    expect((await mcp(t.access_token, call("list_volunteer_comments", { eventId: "ev-a1" }))).status).toBe(403)
  })
  it("answers to the event's questions need read:answers and the owner's permission, like comments", async () => {
    const t = await tokens(["read:events", "read:registrations"])
    expect((await (await mcp(t.access_token, call("list_question_answers", { eventId: "ev-a1" }))).json()).error.code).toBe(-32001)
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = true
    expect((await mcp(t.access_token, call("list_question_answers", { eventId: "ev-a1" }))).status).toBe(403)
  })
  it("withdrawing personal data removes it from the grants: allowing it again does not bring it back", async () => {
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = true
    const t = await tokens(["read:events", "read:contacts"])
    session.current = { level: "owner", user: { id: "u-a", role: "admin" }, organizationId: "org-a" }
    const patch = (body: unknown) => settingsRoute.PATCH(new Request(`${BASE}/api/admin/mcp/settings`, { method: "PATCH", body: JSON.stringify(body) }))
    await patch({ personalData: false })
    await patch({ personalData: true })
    expect([...fake.state.grants.values()][0].scopes).toEqual(["read:events"])
    expect((await mcp(t.access_token, call("get_registration_contacts", { eventId: "ev-a1" }))).status).toBe(403)
  })
  it("reserves before the call, then keeps the real count; refuses a call that would pass the daily cap", async () => {
    const t = await tokens()
    fake.state.logs.push({ id: "old", at: new Date(), organizationId: "org-a", itemCount: MCP_DAILY_ITEM_CAP - 100 })
    await mcp(t.access_token, call("list_events"))
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "list_events", itemCount: 1 })
    // 4 901 used: a page tool reserves 100 and would pass the cap.
    const json = await (await mcp(t.access_token, call("list_events"))).json()
    expect(json.error.message).toContain("Limite quotidienne")
    // get_connection reserves 1 only: still answered.
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(200)
  })
  it("keeps the reservation when the real count cannot be written (counted high, never low)", async () => {
    const t = await tokens()
    const update = fake.db.mcpAccessLog.update
    fake.db.mcpAccessLog.update = async () => { throw new Error("down") }
    try {
      expect((await mcp(t.access_token, call("list_events"))).status).toBe(200)
      expect(fake.state.logs.at(-1)).toMatchObject({ tool: "list_events", itemCount: 100 })
    } finally {
      fake.db.mcpAccessLog.update = update
    }
  })
})

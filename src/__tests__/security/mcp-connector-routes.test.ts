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

async function codeFor(scopes: ("read:events" | "read:registrations" | "read:contacts" | "draft:messages" | "propose:changes")[] = ["read:events"], user = "u-a", org = "org-a") {
  const p = pkce()
  const r = await store.createAuthorizationCode({ adminUserId: user, organizationId: org, sessionVersion: 0, clientId: CLIENT, clientName: "Claude", scopes, redirectUri: REDIRECT, codeChallenge: p.challenge, resource: RESOURCE })
  if (!r.ok) throw new Error(`consent refused: ${r.reason}`)
  return { code: r.code, verifier: p.verifier }
}
async function tokens(scopes: ("read:events" | "read:registrations" | "read:contacts" | "draft:messages" | "propose:changes")[] = ["read:events"], user = "u-a", org = "org-a") {
  const { code, verifier } = await codeFor(scopes, user, org)
  const res = await tokenRoute.POST(form("/api/oauth/token", { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: REDIRECT, client_id: CLIENT, resource: RESOURCE }))
  expect(res.status).toBe(200)
  return res.json() as Promise<{ access_token: string; refresh_token: string; scope: string }>
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", BASE)
  const s = fake.state
  s.globalEnabled = true; s.logBroken = false; s.openBeta = ["aiAssistants"]
  s.globalSince = new Date(Date.UTC(2026, 0, 1)); s.globalValue = null; s.locks.length = 0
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
  it("a replayed code is refused and deletes the tokens of the first exchange (audit E5)", async () => {
    const { code, verifier } = await codeFor()
    const exchange = () => tokenRoute.POST(form("/api/oauth/token", { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: REDIRECT, client_id: CLIENT, resource: RESOURCE }))
    const first = await exchange()
    expect(first.status).toBe(200)
    const t = await first.json()
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(200)
    const replay = await exchange()
    expect(replay.status).toBe(400)
    expect((await replay.json()).error).toBe("invalid_grant")
    // Both tokens of the first exchange are gone.
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(401)
    expect((await tokenRoute.POST(form("/api/oauth/token", { grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: CLIENT }))).status).toBe(400)
    // The used code stays until it expires (so a later replay is still recognised), then the cleanup deletes it.
    expect(fake.state.codes.size).toBe(1)
    await store.pruneMcpAuthorisations(new Date(Date.now() + 3600_000))
    expect(fake.state.codes.size).toBe(0)
  })
  it("a code burnt by a failed exchange issued nothing, and a second try is refused without effect on other grants (audit E5)", async () => {
    const other = await tokens(["read:events"], "u-a2")
    const { code, verifier } = await codeFor()
    expect((await tokenRoute.POST(form("/api/oauth/token", { grant_type: "authorization_code", code, code_verifier: "wrong".repeat(10), redirect_uri: REDIRECT, client_id: CLIENT, resource: RESOURCE }))).status).toBe(400)
    expect((await tokenRoute.POST(form("/api/oauth/token", { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: REDIRECT, client_id: CLIENT, resource: RESOURCE }))).status).toBe(400)
    expect((await mcp(other.access_token, call("get_connection"))).status).toBe(200)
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
  it("a message draft needs its own right (lot 4): without it, 403 asking for draft:messages and nothing stored", async () => {
    const t = await tokens(["read:events", "read:registrations"])
    const res = await mcp(t.access_token, call("draft_targeted_message", { eventId: "x", audience: { kind: "event" }, subject: "s", message: "m" }))
    expect(res.status).toBe(403)
    expect(res.headers.get("www-authenticate")).toContain("draft:messages")
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "draft_targeted_message", outcome: "insufficient_scope" })
  })
  it("with the right, a draft is stored for the organiser and nothing is sent; a foreign event is refused (lot 4)", async () => {
    const t = await tokens(["read:events", "draft:messages"])
    const res = await mcp(t.access_token, call("draft_targeted_message", { eventId: "ev-a1", audience: { kind: "event" }, subject: "Merci", message: "Bonjour {prénom}" }))
    const r = await result(res)
    expect(r).toMatchObject({ draftId: "draft-1", sent: false })
    expect(fake.state.drafts).toEqual([expect.objectContaining({ organizationId: "org-a", eventId: "ev-a1", clientName: "Claude", audience: { kind: "event" } })])
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "draft_targeted_message", outcome: "ok", itemCount: 1 })
    const foreign = await (await mcp(t.access_token, call("draft_targeted_message", { eventId: "ev-b1", audience: { kind: "event" }, subject: "Merci", message: "Bonjour" }))).json()
    expect(foreign.result.isError).toBe(true)
    expect(fake.state.drafts).toHaveLength(1)
  })
  it("proposed event changes need their own right (lot 5): without it, 403 asking for propose:changes", async () => {
    const t = await tokens(["read:events", "draft:messages"])
    const res = await mcp(t.access_token, call("propose_event_changes", { eventId: "ev-a1", operations: [{ op: "update_shift", shiftId: "sh-a1", set: { capacity: 5 } }] }))
    expect(res.status).toBe(403)
    expect(res.headers.get("www-authenticate")).toContain("propose:changes")
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "propose_event_changes", outcome: "insufficient_scope" })
  })
  it("with the right, another organisation's event gives problems and nothing is stored or changed (lot 5)", async () => {
    const t = await tokens(["read:events", "propose:changes"])
    const r = await result(await mcp(t.access_token, call("propose_event_changes", { eventId: "ev-b1", operations: [{ op: "update_shift", shiftId: "sh-b1", set: { capacity: 50 } }] })))
    expect(r).toMatchObject({ applied: false, problems: [{ index: null, message: "Événement introuvable dans votre organisation." }] })
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "propose_event_changes", outcome: "ok" })
  })
  it("a proposed new event needs the same right (lot 5b): without it, 403 asking for propose:changes", async () => {
    const t = await tokens(["read:events", "draft:messages"])
    const res = await mcp(t.access_token, call("propose_new_event", { operations: [{ op: "create_event", title: "Fête", startDate: "2099-07-03", endDate: "2099-07-04" }] }))
    expect(res.status).toBe(403)
    expect(res.headers.get("www-authenticate")).toContain("propose:changes")
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "propose_new_event", outcome: "insufficient_scope" })
  })
  it("with the right, a new event without create_event first gives problems and nothing is stored (lot 5b)", async () => {
    const t = await tokens(["read:events", "propose:changes"])
    const r = await result(await mcp(t.access_token, call("propose_new_event", { operations: [{ op: "create_shift", roleName: "Bar", label: "Soir", date: "2099-07-03", startTime: "18:00", endTime: "23:00", capacity: 4 }] })))
    expect(r).toMatchObject({ applied: false, problems: [{ index: 0, message: "La première opération crée l'événement : create_event." }] })
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "propose_new_event", outcome: "ok" })
  })
  it("refuses an unknown tool, and inherited names, with a refusal line each and nothing reserved (audit E3)", async () => {
    const t = await tokens()
    for (const name of ["delete_everything", "constructor", "toString", "__proto__"]) {
      const json = await (await mcp(t.access_token, call(name))).json()
      expect(json.error?.code, name).toBe(-32602)
    }
    expect(fake.state.logs.map((l) => [l.tool, l.outcome, l.itemCount])).toEqual([
      ["delete_everything", "unknown_tool", null], ["constructor", "unknown_tool", null], ["toString", "unknown_tool", null], ["__proto__", "unknown_tool", null],
    ])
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
  it("keeps the earlier rights the screen sent as kept, and only those (staging trial, 17 December 2026)", async () => {
    await post({ decision: "allow", params: params({ scope: "read:events read:registrations draft:messages" }) })
    await post({ decision: "allow", params: params({ scope: "read:events" }), kept: ["draft:messages", "unknown:scope"] })
    expect([...fake.state.grants.values()][0].scopes).toEqual(["read:events", "draft:messages"])
    const tooMany = await post({ decision: "allow", params: params(), kept: Array.from({ length: 11 }, () => "read:events") })
    expect(tooMany.status).toBe(400)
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
  it("the daily cap counts the summary lines of list_question_answers, not only the page of items (audit E1)", async () => {
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = true
    const t = await tokens(["read:events", "read:answers"] as never)
    const res = await mcp(t.access_token, call("list_question_answers", { eventId: "ev-a1", limit: 1 }))
    const body = await result(res)
    const rows = body.questions.reduce((n: number, q: { rows: unknown[] }) => n + q.rows.length, 0)
    expect(rows).toBeGreaterThan(0)
    const { itemsIn } = await import("@/lib/mcp-organiser-tools")
    const count = fake.state.logs.at(-1)!.itemCount as number
    expect(count).toBe(itemsIn(body))
    // At least the page, each question and each summary line (a multiple-choice answer's values add more).
    expect(count).toBeGreaterThanOrEqual(body.items.length + body.questions.length + rows)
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

// Audit A3: hosted assistants share their provider's addresses, so a limit by address alone lets
// one organisation use up every other organisation's budget.
const limiter = vi.mocked((await import("@/lib/rate-limit")).rateLimit)
const realRateLimit = (await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit")).rateLimit
describe("rate limits by grant and by organisation (audit A3)", () => {
  const calls = (route: string) => limiter.mock.calls.filter((c) => c[1] === route)
  const allow = async () => ({ ok: true, remaining: 10, retryAfter: 0 })
  beforeEach(() => { limiter.mockReset(); limiter.mockImplementation(allow) })

  it("an authenticated call counts against its grant and its organisation; the address limit stays wide", async () => {
    const t = await tokens()
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(200)
    const grantId = [...fake.state.grants.keys()][0]
    expect(calls("mcp_organiser")).toEqual([["203.0.113.9", "mcp_organiser", 600, 60_000]])
    expect(calls("mcp_grant")).toEqual([[grantId, "mcp_grant", 120, 60_000]])
    expect(calls("mcp_org")).toEqual([["org-a", "mcp_org", 300, 60_000]])
  })

  it("a request without a valid token touches no grant's or organisation's budget", async () => {
    expect((await mcp(null, call("get_connection"))).status).toBe(401)
    expect((await mcp(`bva_${"x".repeat(43)}`, call("get_connection"))).status).toBe(401)
    expect(calls("mcp_organiser")).toHaveLength(2)
    expect(calls("mcp_grant")).toEqual([])
    expect(calls("mcp_org")).toEqual([])
  })

  it("one organisation using up its budget does not refuse another behind the same address", async () => {
    // The real limiter, on its in-memory store (NODE_ENV=test).
    limiter.mockImplementation((key, route, limit, windowMs) => realRateLimit(key, route, limit, windowMs))
    const a = await tokens()
    const b = await tokens(["read:events"], "u-b", "org-b")
    const list = { jsonrpc: "2.0", id: 1, method: "tools/list" }
    for (let i = 0; i < 120; i++) expect((await mcp(a.access_token, list)).status).toBe(200)
    const refused = await mcp(a.access_token, list)
    expect(refused.status).toBe(429)
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0)
    // Same address (getClientIp is fixed here), another organisation: still served.
    expect((await mcp(b.access_token, list)).status).toBe(200)
  })

  it("the organisation's budget is shared by its assistants, and refuses with 429", async () => {
    limiter.mockImplementation(async (_key, route) => (route === "mcp_org" ? { ok: false, remaining: 0, retryAfter: 17 } : { ok: true, remaining: 10, retryAfter: 0 }))
    const t = await tokens()
    const res = await mcp(t.access_token, call("get_connection"))
    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).toBe("17")
    expect(fake.state.logs).toEqual([expect.objectContaining({ organizationId: "org-a", outcome: "rate_limited_org", itemCount: null })])
  })

  it("a grant over its budget is not counted against its organisation", async () => {
    limiter.mockImplementation(async (_key, route) => (route === "mcp_grant" ? { ok: false, remaining: 0, retryAfter: 5 } : { ok: true, remaining: 10, retryAfter: 0 }))
    const t = await tokens()
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(429)
    expect(calls("mcp_org")).toEqual([])
  })

  it("the consent counts by account, then the token and revocation endpoints by a wider address limit", async () => {
    const params = { response_type: "code", client_id: CLIENT, redirect_uri: REDIRECT, code_challenge: pkce().challenge, code_challenge_method: "S256", scope: "read:events", state: "st", resource: RESOURCE }
    await consentRoute.POST(new Request(`${BASE}/api/admin/mcp/consent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision: "allow", params }) }))
    expect(calls("mcp_consent")).toEqual([["203.0.113.9", "mcp_consent", 60, 60_000]])
    expect(calls("mcp_consent_account")).toEqual([["u-a", "mcp_consent_account", 20, 60_000]])
    await tokenRoute.POST(form("/api/oauth/token", { grant_type: "refresh_token", refresh_token: "bvr_x", client_id: CLIENT }))
    await revokeRoute.POST(form("/api/oauth/revoke", { token: "bvr_x", client_id: CLIENT }))
    expect(calls("mcp_token")).toEqual([["203.0.113.9", "mcp_token", 120, 60_000]])
    expect(calls("mcp_revoke")).toEqual([["203.0.113.9", "mcp_revoke", 60, 60_000]])
  })
})

// Audit E3: a call refused after its token is read leaves an access log line saying why.
describe("refused calls in the access log (audit E3)", () => {
  const allow = async () => ({ ok: true, remaining: 10, retryAfter: 0 })
  beforeEach(() => { limiter.mockReset(); limiter.mockImplementation(allow) })
  const refusals = () => fake.state.logs.filter((l) => l.outcome !== "ok").map((l) => ({ tool: l.tool, outcome: l.outcome, itemCount: l.itemCount, adminUserId: l.adminUserId, clientId: l.clientId }))

  it("a grant over its rate limit: one line, without reading the body", async () => {
    limiter.mockImplementation(async (_key, route) => (route === "mcp_grant" ? { ok: false, remaining: 0, retryAfter: 5 } : { ok: true, remaining: 10, retryAfter: 0 }))
    const t = await tokens()
    expect((await mcp(t.access_token, call("list_events"))).status).toBe(429)
    expect(refusals()).toEqual([{ tool: null, outcome: "rate_limited_grant", itemCount: null, adminUserId: "u-a", clientId: CLIENT }])
  })

  it("a missing right and a personal right the organisation does not allow", async () => {
    const t = await tokens(["read:registrations"])
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(403)
    expect((await (await mcp(t.access_token, call("get_registration_contacts", { eventId: "ev-a1" }))).json()).error.code).toBe(-32001)
    expect(refusals().map((r) => [r.tool, r.outcome, r.itemCount])).toEqual([["get_connection", "insufficient_scope", null], ["get_registration_contacts", "personal_data_refused", null]])
  })

  it("the daily cap: a refusal line, and refusals never count against the cap", async () => {
    const t = await tokens()
    fake.state.logs.push({ id: "old", at: new Date(), organizationId: "org-a", itemCount: MCP_DAILY_ITEM_CAP - 50, outcome: "ok" })
    expect((await (await mcp(t.access_token, call("list_events"))).json()).error.message).toContain("Limite quotidienne")
    expect(refusals().map((r) => [r.tool, r.outcome, r.itemCount])).toEqual([["list_events", "daily_cap", null]])
    // Many refusals later, the cap still has its 50 items: get_connection (1) is served.
    for (let i = 0; i < 10; i++) await mcp(t.access_token, call("nope"))
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(200)
  })

  it("at most 20 refusal lines per grant and minute, so a client stuck on its limit does not fill the log", async () => {
    limiter.mockImplementation((key, route, limit, windowMs) => realRateLimit(key, route, limit, windowMs))
    const t = await tokens()
    for (let i = 0; i < 30; i++) await mcp(t.access_token, call("nope"))
    expect(refusals()).toHaveLength(20)
    expect(limiter.mock.calls.filter((c) => c[1] === "mcp_refusal_log")[0].slice(1)).toEqual(["mcp_refusal_log", 20, 60_000])
  })

  it("still refuses when the refusal line cannot be written", async () => {
    const t = await tokens()
    fake.state.logBroken = true
    const json = await (await mcp(t.access_token, call("nope"))).json()
    expect(json.error.code).toBe(-32602)
  })

  it("a served call is marked ok", async () => {
    const t = await tokens()
    expect((await mcp(t.access_token, call("get_connection"))).status).toBe(200)
    expect(fake.state.logs.at(-1)).toMatchObject({ tool: "get_connection" })
    expect(refusals()).toEqual([])
  })
})

// Audit A4, the race between a consent and the owner switching off.
describe("consent and settings serialised on the organisation's row (audit A4)", () => {
  const params = () => ({ response_type: "code", client_id: CLIENT, redirect_uri: REDIRECT, code_challenge: pkce().challenge, code_challenge_method: "S256", scope: "read:events read:contacts", state: "st", resource: RESOURCE })
  const post = () => consentRoute.POST(new Request(`${BASE}/api/admin/mcp/consent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision: "allow", params: params() }) }))

  it("a consent whose first look saw the connector on writes nothing once the owner has switched it off", async () => {
    // The route's first look reads the organisation as it was when the screen was answered…
    const stale = { ...fake.state.orgs.get("org-a")!, mcpEnabled: true }
    vi.spyOn(extraDb.organization, "findUnique").mockResolvedValueOnce(stale as never)
    // …while the owner switched off in between: the decision under lock sees it.
    fake.state.orgs.get("org-a")!.mcpEnabled = false
    expect((await post()).status).toBe(403)
    expect(fake.state.grants.size).toBe(0)
    expect(fake.state.codes.size).toBe(0)
  })

  it("contacts are filtered as the owner allows them under the lock, not at the first look", async () => {
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = true
    const stale = { ...fake.state.orgs.get("org-a")! }
    vi.spyOn(extraDb.organization, "findUnique").mockResolvedValueOnce(stale as never)
    fake.state.orgs.get("org-a")!.mcpPersonalDataAllowed = false
    const res = await post()
    expect(new URL((await res.json()).redirectTo).searchParams.get("code")).toMatch(/^bvc_/)
    expect([...fake.state.grants.values()][0].scopes).toEqual(["read:events"])
  })

  it("the owner's settings lock the organisation's row before reading and writing it", async () => {
    session.current = { level: "owner", user: { id: "u-a", role: "admin" }, organizationId: "org-a" }
    await settingsRoute.PATCH(new Request(`${BASE}/api/admin/mcp/settings`, { method: "PATCH", body: JSON.stringify({ enabled: false }) }))
    expect(fake.state.locks).toEqual([expect.stringMatching(/FROM "Organization" WHERE "id" = \? FOR UPDATE$/)])
  })
})

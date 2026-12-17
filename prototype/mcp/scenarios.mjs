// Scenarios for the throwaway prototype (#1742, lot 0). Starts the server in-process on a free port.
import crypto from "node:crypto"
import assert from "node:assert/strict"

process.env.PORT = "4390"
const { app, isForbiddenAddress } = await import("./server.mjs")
const srv = app.listen(4390, "127.0.0.1")
await new Promise((r) => srv.once("listening", r))

const BASE = "http://127.0.0.1:4390"
const MCP = `${BASE}/mcp`
const CLIENT = "proto-test-client"
const REDIRECT = "http://127.0.0.1:4391/callback"
const results = []
async function step(name, fn) {
  try { await fn(); results.push(["PASS", name]) } catch (e) { results.push(["FAIL", name, e.message]) }
}
const b64url = (b) => b.toString("base64url")
const pkce = () => { const verifier = b64url(crypto.randomBytes(32)); return { verifier, challenge: b64url(crypto.createHash("sha256").update(verifier).digest()) } }
const admin = (body) => fetch(`${BASE}/proto/admin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
const meta = await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()

async function getCode({ scopes, challenge, redirect = REDIRECT, resource = MCP, clientId = CLIENT, decision = "allow" }) {
  const u = new URL(meta.authorization_endpoint)
  Object.entries({ client_id: clientId, redirect_uri: redirect, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", scope: scopes.join(" "), resource, state: "st-1" }).forEach(([k, v]) => u.searchParams.set(k, v))
  const page = await fetch(u, { redirect: "manual" })
  if (page.status !== 200) return { status: page.status, location: page.headers.get("location") }
  const html = await page.text()
  const request = /name="request" value="([^"]+)"/.exec(html)[1]; const csrf = /name="csrf" value="([^"]+)"/.exec(html)[1]
  const cookie = page.headers.get("set-cookie").split(";")[0]
  const r = await fetch(`${BASE}/consent`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded", cookie }, body: new URLSearchParams({ request, csrf, decision }) })
  const loc = new URL(r.headers.get("location"))
  return { status: r.status, code: loc.searchParams.get("code"), iss: loc.searchParams.get("iss"), error: loc.searchParams.get("error"), html, referrer: r.headers.get("referrer-policy") }
}
const token = (params) => fetch(meta.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: CLIENT, ...params }) })
async function login(scopes) {
  const p = pkce(); const c = await getCode({ scopes, challenge: p.challenge })
  const t = await (await token({ grant_type: "authorization_code", code: c.code, code_verifier: p.verifier, redirect_uri: REDIRECT, resource: MCP })).json()
  return t
}
let rpcId = 0
const rpc = (tok, method, params = {}) => fetch(MCP, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }) })
const init = (tok) => rpc(tok, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "scenarios", version: "0" } })
const callTool = (tok, name, args = {}) => rpc(tok, "tools/call", { name, arguments: args })

// 1. Discovery
await step("401 without token, with resource_metadata in WWW-Authenticate", async () => {
  const r = await init(null); assert.equal(r.status, 401)
  assert.match(r.headers.get("www-authenticate"), /resource_metadata="http:\/\/127\.0\.0\.1:4390\/\.well-known\/oauth-protected-resource\/mcp"/)
})
await step("protected resource metadata names the authorization server and scopes", async () => {
  const m = await (await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`)).json()
  assert.equal(m.resource, MCP); assert.ok(m.authorization_servers.length === 1); assert.ok(m.scopes_supported.includes("read:events"))
})
await step("AS metadata: S256 only, CIMD supported, no registration endpoint (no DCR)", async () => {
  assert.deepEqual(meta.code_challenge_methods_supported, ["S256"]); assert.equal(meta.client_id_metadata_document_supported, true); assert.equal(meta.registration_endpoint, undefined)
})

// 2. Nominal flow
let t1
await step("full flow: consent page shows unverified client name and AI-provider notice", async () => {
  const p = pkce(); const c = await getCode({ scopes: ["read:events"], challenge: p.challenge })
  assert.match(c.html, /non vérifié/); assert.match(c.html, /fournisseur d'IA/); assert.equal(c.iss, BASE); assert.equal(c.referrer, "no-referrer")
  const r = await token({ grant_type: "authorization_code", code: c.code, code_verifier: p.verifier, redirect_uri: REDIRECT, resource: MCP })
  t1 = await r.json(); assert.equal(r.status, 200); assert.ok(t1.access_token && t1.refresh_token); assert.equal(t1.scope, "read:events")
})
await step("list_events returns only the token's organisation", async () => {
  const r = await callTool(t1.access_token, "list_events"); const j = await r.json()
  const ev = JSON.parse(j.result.content[0].text); assert.deepEqual(ev.map((e) => e.id), ["ev-a1"])
})
await step("cross-tenant: list_shifts on another organisation's event says not found", async () => {
  const j = await (await callTool(t1.access_token, "list_shifts", { eventId: "ev-b1" })).json()
  assert.equal(j.result.isError, true)
})

// 3. Step-up
await step("missing scope: 403 insufficient_scope with the union of scopes", async () => {
  const r = await callTool(t1.access_token, "list_registrations", { eventId: "ev-a1" })
  assert.equal(r.status, 403); assert.match(r.headers.get("www-authenticate"), /error="insufficient_scope", scope="read:events read:registrations"/)
})
await step("after step-up: registrations without contacts, comment marked untrusted", async () => {
  const t = await login(["read:events", "read:registrations"])
  const j = await (await callTool(t.access_token, "list_registrations", { eventId: "ev-a1", includeComments: true })).json()
  const [row] = JSON.parse(j.result.content[0].text)
  assert.equal(row.email, undefined); assert.equal(row.phone, undefined); assert.equal(row.volunteerComment.untrusted, true)
})
await step("comments are excluded unless asked for", async () => {
  const t = await login(["read:events", "read:registrations"])
  const j = await (await callTool(t.access_token, "list_registrations", { eventId: "ev-a1" })).json()
  assert.equal(JSON.parse(j.result.content[0].text)[0].volunteerComment, undefined)
})

// 4. Code and PKCE attacks
await step("wrong PKCE verifier refused", async () => {
  const p = pkce(); const c = await getCode({ scopes: ["read:events"], challenge: p.challenge })
  const r = await token({ grant_type: "authorization_code", code: c.code, code_verifier: pkce().verifier, redirect_uri: REDIRECT, resource: MCP })
  assert.equal(r.status, 400)
})
await step("code replay refused", async () => {
  const p = pkce(); const c = await getCode({ scopes: ["read:events"], challenge: p.challenge })
  const ok = await token({ grant_type: "authorization_code", code: c.code, code_verifier: p.verifier, redirect_uri: REDIRECT, resource: MCP }); assert.equal(ok.status, 200)
  const again = await token({ grant_type: "authorization_code", code: c.code, code_verifier: p.verifier, redirect_uri: REDIRECT, resource: MCP }); assert.equal(again.status, 400)
})
await step("unregistered redirect_uri refused before any consent", async () => {
  const c = await getCode({ scopes: ["read:events"], challenge: pkce().challenge, redirect: "http://127.0.0.1:9999/steal" })
  assert.equal(c.status, 400)
})
await step("token for another resource refused at authorization", async () => {
  const c = await getCode({ scopes: ["read:events"], challenge: pkce().challenge, resource: "https://evil.example/mcp" })
  assert.equal(c.status, 400)
})
await step("consent denied returns access_denied, no code", async () => {
  const c = await getCode({ scopes: ["read:events"], challenge: pkce().challenge, decision: "deny" })
  assert.equal(c.error, "access_denied"); assert.equal(c.code, null)
})
await step("consent POST without the CSRF cookie refused", async () => {
  const u = new URL(meta.authorization_endpoint)
  Object.entries({ client_id: CLIENT, redirect_uri: REDIRECT, response_type: "code", code_challenge: pkce().challenge, code_challenge_method: "S256", scope: "read:events", resource: MCP }).forEach(([k, v]) => u.searchParams.set(k, v))
  const html = await (await fetch(u)).text()
  const request = /name="request" value="([^"]+)"/.exec(html)[1]; const csrf = /name="csrf" value="([^"]+)"/.exec(html)[1]
  const r = await fetch(`${BASE}/consent`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ request, csrf, decision: "allow" }) })
  assert.equal(r.status, 400)
})

// 5. Refresh rotation
await step("refresh rotates; replaying the old refresh token revokes the whole family", async () => {
  const t = await login(["read:events"])
  const r1 = await (await token({ grant_type: "refresh_token", refresh_token: t.refresh_token })).json(); assert.ok(r1.access_token)
  const replay = await token({ grant_type: "refresh_token", refresh_token: t.refresh_token }); assert.equal(replay.status, 400)
  const after = await init(r1.access_token); assert.equal(after.status, 401, "new access token of the family must be dead")
})

// 6. Live authority and switches
await step("role removed: existing token refused at once", async () => {
  const t = await login(["read:events"]); await admin({ roleRemoved: true })
  const r = await init(t.access_token); await admin({ roleRemoved: false }); assert.equal(r.status, 401)
})
await step("organisation switch off: existing token refused", async () => {
  const t = await login(["read:events"]); await admin({ orgOn: false })
  const r = await init(t.access_token); await admin({ orgOn: true }); assert.equal(r.status, 401)
})
await step("global switch off: existing token refused", async () => {
  const t = await login(["read:events"]); await admin({ globalOn: false })
  const r = await init(t.access_token); await admin({ globalOn: true }); assert.equal(r.status, 401)
})
await step("access log down: call refused (fail-closed)", async () => {
  const t = await login(["read:events"]); await admin({ logBroken: true })
  const r = await callTool(t.access_token, "list_events"); await admin({ logBroken: false }); assert.equal(r.status, 503)
})
await step("token in query string is not accepted", async () => {
  const t = await login(["read:events"])
  const r = await fetch(`${MCP}?access_token=${t.access_token}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) })
  assert.equal(r.status, 401)
})

// 7. CIMD guard (no network needed for these)
await step("CIMD: http, root path, private and loopback addresses refused", async () => {
  for (const id of ["http://client.example/meta.json", "https://client.example/", "https://127.0.0.1/meta.json", "https://10.0.0.5/m", "https://[::1]/m", "https://169.254.169.254/latest"]) {
    const c = await getCode({ scopes: ["read:events"], challenge: pkce().challenge, clientId: id, redirect: "https://client.example/cb" })
    assert.notEqual(c.status, 200, id)
  }
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"]) assert.equal(isForbiddenAddress(ip), true, ip)
  assert.equal(isForbiddenAddress("93.184.215.14"), false)
})

srv.close()
for (const [s, n, e] of results) console.log(`${s}  ${n}${e ? `  -> ${e}` : ""}`)
const failed = results.filter((r) => r[0] === "FAIL").length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)

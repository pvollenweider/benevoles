import { createHash, randomBytes } from "node:crypto"
import { describe, expect, it, vi } from "vitest"
import { mcpScopeLabel } from "../mcp-scope-label"
import {
  consentScopes, keptScopes,
  MCP_DEFAULT_SCOPES, MCP_PERSONAL_SCOPES, authorizationRedirect, effectiveScopes, isRegistrableRedirectUri, mcpResourceUrl, newSecret,
  mcpAssistantsLinkVisible, mcpSwitchOffer, parseScopes, redirectUriAllowed, requestedScopes, sameResource, verifyPkceS256,
} from "../mcp-oauth"
import { McpClientError, clientIdUrl, clientPublisher, isForbiddenAddress, metadataAddressAllowed, ownAddresses, parseClientMetadata, preregisteredClients, resolveMcpClient, clearMcpClientCache } from "../mcp-client-metadata"
import { checkAuthorizeRequest } from "../mcp-authorize"

describe("scopes", () => {
  it("the labels of the personal-data rights say they give the person's name too (audit E4)", () => {
    // get_registration_contacts, list_volunteer_comments and list_question_answers return firstName and lastName.
    for (const scope of MCP_PERSONAL_SCOPES) expect(mcpScopeLabel(scope), scope).toMatch(/\bnom\b/)
  })
  it("keeps known scopes once, in canonical order", () => {
    expect(parseScopes("read:registrations  read:events read:events admin:all")).toEqual(["read:events", "read:registrations"])
    expect(parseScopes(null)).toEqual([])
  })
  it("defaults to the least when nothing known is asked", () => {
    expect(requestedScopes("offline_access")).toEqual([...MCP_DEFAULT_SCOPES])
  })
  it("cuts a token's scopes to what the grant still allows", () => {
    expect(effectiveScopes(["read:events", "read:contacts"], ["read:events"])).toEqual(["read:events"])
  })
})

describe("PKCE S256", () => {
  const verifier = randomBytes(32).toString("base64url")
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  it("accepts the matching verifier only", () => {
    expect(verifyPkceS256(verifier, challenge)).toBe(true)
    expect(verifyPkceS256(randomBytes(32).toString("base64url"), challenge)).toBe(false)
  })
  it("refuses malformed verifiers and challenges (plain method included)", () => {
    expect(verifyPkceS256("short", challenge)).toBe(false)
    expect(verifyPkceS256(verifier, verifier)).toBe(false)
    expect(verifyPkceS256(undefined, challenge)).toBe(false)
  })
})

describe("redirect URIs", () => {
  it("matches exactly, except the port of a loopback address", () => {
    expect(redirectUriAllowed("https://claude.ai/api/mcp/auth_callback", ["https://claude.ai/api/mcp/auth_callback"])).toBe(true)
    expect(redirectUriAllowed("https://claude.ai/api/mcp/auth_callback/", ["https://claude.ai/api/mcp/auth_callback"])).toBe(false)
    expect(redirectUriAllowed("http://localhost:53210/callback", ["http://localhost/callback"])).toBe(true)
    expect(redirectUriAllowed("http://127.0.0.1:9/callback", ["http://localhost/callback"])).toBe(false)
    expect(redirectUriAllowed("http://localhost:1/other", ["http://localhost/callback"])).toBe(false)
    expect(redirectUriAllowed("https://localhost:1/callback", ["http://localhost/callback"])).toBe(false)
    expect(redirectUriAllowed("https://claude.ai/cb#x", ["https://claude.ai/cb#x"])).toBe(false)
  })
  it("a loopback redirect must be the registered address with only its port changed, written the same way (audit E6)", () => {
    const reg = ["http://127.0.0.1/callback"]
    expect(redirectUriAllowed("http://127.0.0.1:53111/callback", reg)).toBe(true)
    expect(redirectUriAllowed("http://127.0.0.1/callback", reg)).toBe(true)
    for (const variant of [
      "http://127.0.0.1:53111/callback#", "http://127.0.0.1:53111/callback?", "http://127.0.0.1:53111/x/../callback", "http://127.0.0.1:53111/%2e/callback",
      "http://127.0.0.1:53111\\callback", "http://127.0.0.1:53111/callback/", "http://127.0.0.1:53111/Callback", "http://127.0.\t0.1:53111/callback",
      "http://2130706433:53111/callback", "http://0x7f000001:53111/callback", "http://127.1:53111/callback", "http://127.0.0.1:053111/callback",
      "HTTP://127.0.0.1:53111/callback", "http://localhost:53111/callback",
    ]) expect(redirectUriAllowed(variant, reg), JSON.stringify(variant)).toBe(false)
    expect(isRegistrableRedirectUri("http://127.0.0.1/cb#")).toBe(false)
  })
  it("registers https or loopback http only", () => {
    expect(isRegistrableRedirectUri("https://claude.ai/cb")).toBe(true)
    expect(isRegistrableRedirectUri("http://127.0.0.1/cb")).toBe(true)
    expect(isRegistrableRedirectUri("http://evil.example/cb")).toBe(false)
    expect(isRegistrableRedirectUri("javascript:alert(1)")).toBe(false)
    expect(isRegistrableRedirectUri("https://u:p@claude.ai/cb")).toBe(false)
  })
  it("adds the answer's parameters to the return address", () => {
    expect(authorizationRedirect("https://claude.ai/cb?x=1", { code: "c", state: "s", iss: "https://www.benevol.app", error: undefined })).toBe("https://claude.ai/cb?x=1&code=c&state=s&iss=https%3A%2F%2Fwww.benevol.app")
  })
})

describe("resource and secrets", () => {
  it("names the MCP endpoint on the apex host", () => {
    expect(mcpResourceUrl("https://www.benevol.app/")).toBe("https://www.benevol.app/api/mcp")
    expect(sameResource("https://www.benevol.app/api/mcp/", "https://www.benevol.app/api/mcp")).toBe(true)
    expect(sameResource("https://www.benevol.app/api/mcp2", "https://www.benevol.app/api/mcp")).toBe(false)
    expect(sameResource(null, "https://www.benevol.app/api/mcp")).toBe(false)
  })
  it("makes distinct prefixed secrets", () => {
    const a = newSecret("bva")
    expect(a).toMatch(/^bva_[A-Za-z0-9_-]{43}$/)
    expect(newSecret("bva")).not.toBe(a)
  })
})

describe("client metadata documents", () => {
  const ID = "https://claude.ai/oauth/mcp-oauth-client-metadata"
  it("forbids private, loopback, link-local, metadata and special addresses", () => {
    for (const ip of ["127.0.0.1", "10.0.0.1", "172.20.1.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd12::1", "fe80::1", "::ffff:10.0.0.1", "not-an-ip"]) expect(isForbiddenAddress(ip), ip).toBe(true)
    expect(isForbiddenAddress("160.79.104.10")).toBe(false)
    // IPv6 forms that embed or tunnel IPv4, and the other non-global ranges (security review).
    for (const ip of ["::7f00:1", "::127.0.0.1", "64:ff9b::a00:1", "2002:a00:1::", "2002:7f00:1::1", "2001:0:4136:e378::1", "fec0::1", "2001:db8::1", "ff02::1"]) expect(isForbiddenAddress(ip), ip).toBe(true)
    expect(isForbiddenAddress("2606:4700:4700::1111")).toBe(false)
    expect(isForbiddenAddress("2002:5db8:d70e::1")).toBe(false)
  })
  it("refuses the special ranges the external audit listed, and any IPv6 outside global unicast (audit E7)", () => {
    for (const ip of ["192.88.99.1", "100::1", "2001:2::1", "2001:20::1", "2001:2f:ffff::1", "3fff::1", "5f00::1", "4000::1", "1::1"]) expect(isForbiddenAddress(ip), ip).toBe(true)
    for (const ip of ["2a00:1450:4001:80b::200e", "2606:4700:4700::1111", "2001:4860:4860::8888"]) expect(isForbiddenAddress(ip), ip).toBe(false)
  })
  it("never fetches from the server's own public addresses, so not through the proxy in front of it (audit E7)", async () => {
    clearMcpClientCache()
    const ownSet = await ownAddresses(async () => [{ address: "203.0.114.7" }, { address: "2a01:4f8:0:0::7" }], "https://staging.benevol.app")
    expect(metadataAddressAllowed("203.0.114.7", ownSet)).toBe(false)
    expect(metadataAddressAllowed("2a01:4f8::7", ownSet)).toBe(false)
    // The server's IPv4 address written as IPv6 (an AAAA record can say so) is still its own.
    for (const ip of ["::ffff:203.0.114.7", "::ffff:cb00:7207", "64:ff9b::cb00:7207", "2002:cb00:7207::1"]) expect(metadataAddressAllowed(ip, ownSet), ip).toBe(false)
    expect(metadataAddressAllowed("160.79.104.10", ownSet)).toBe(true)
    // An IP literal client_id equal to the server's address is refused before any request.
    let fetched = false
    await expect(resolveMcpClient("https://203.0.114.7/meta", (async () => { fetched = true; return new Response("{}") }) as never)).rejects.toThrow(/forbidden address/)
    expect(fetched).toBe(false)
    // A failed lookup of our own host leaves the list empty; the other checks still apply.
    clearMcpClientCache()
    expect((await ownAddresses(async () => { throw new Error("ENOTFOUND") }, "https://staging.benevol.app")).size).toBe(0)
    clearMcpClientCache()
  })
  it("accepts an https URL with a path only", () => {
    expect(clientIdUrl(ID).hostname).toBe("claude.ai")
    for (const bad of ["http://claude.ai/m", "https://claude.ai/", "https://claude.ai:8443/m", "https://u:p@claude.ai/m", "https://127.0.0.1/m", "https://[::1]/m", "not a url"]) expect(() => clientIdUrl(bad), bad).toThrow(McpClientError)
  })
  it("checks the document names itself and has acceptable redirect URIs", () => {
    const ok = parseClientMetadata(ID, { client_id: ID, client_name: "Claude\u202e", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], token_endpoint_auth_method: "none" })
    expect(ok.clientName).toBe("Claude")
    expect(() => parseClientMetadata(ID, { client_id: "https://other.example/m", redirect_uris: ["https://claude.ai/cb"] })).toThrow(McpClientError)
    expect(() => parseClientMetadata(ID, { client_id: ID, redirect_uris: ["http://evil.example/cb"] })).toThrow(McpClientError)
    expect(() => parseClientMetadata(ID, { client_id: ID, redirect_uris: ["https://claude.ai/cb"], token_endpoint_auth_method: "client_secret_basic" })).toThrow(McpClientError)
    expect(parseClientMetadata(ID, { client_id: ID, redirect_uris: ["https://claude.ai/cb"] }).clientName).toBe("claude.ai")
  })
  it("fetches without following redirects, refuses errors, oversize and non-JSON, then caches", async () => {
    clearMcpClientCache()
    const doc = JSON.stringify({ client_id: ID, client_name: "Claude", redirect_uris: ["https://claude.ai/cb"] })
    const calls: RequestInit[] = []
    const fetchOk = (async (_u: unknown, init: RequestInit) => { calls.push(init); return new Response(doc, { status: 200 }) }) as never
    expect((await resolveMcpClient(ID, fetchOk)).clientName).toBe("Claude")
    expect(calls[0].redirect).toBe("manual")
    await resolveMcpClient(ID, fetchOk)
    expect(calls).toHaveLength(1)
    clearMcpClientCache()
    await expect(resolveMcpClient(ID, (async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } })) as never)).rejects.toThrow(McpClientError)
    await expect(resolveMcpClient(ID, (async () => new Response("x".repeat(20_000), { status: 200 })) as never)).rejects.toThrow(/too large/)
    await expect(resolveMcpClient(ID, (async () => new Response("<html>", { status: 200 })) as never)).rejects.toThrow(/not JSON/)
    await expect(resolveMcpClient(ID, (async () => { throw new Error("ECONNREFUSED") }) as never)).rejects.toThrow(McpClientError)
  })
  it("a body that fails while being read (timeout, cut connection) is a client that could not be identified, not a server error (audit E2)", async () => {
    clearMcpClientCache()
    const failing = (error: unknown) => (async () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode("{\"client_id\":")); c.error(error) } }), { status: 200 })) as never
    await expect(resolveMcpClient(ID, failing(new DOMException("The operation was aborted due to timeout", "TimeoutError")))).rejects.toThrow(McpClientError)
    await expect(resolveMcpClient(ID, failing(new Error("socket hang up")))).rejects.toThrow(/could not be read/)
  })
})

describe("checkAuthorizeRequest", () => {
  const ID = "https://claude.ai/oauth/meta"
  const client = { clientId: ID, clientName: "Claude", redirectUris: ["https://claude.ai/cb"] }
  const resolve = async (id: string) => { if (id !== ID) throw new McpClientError("unknown"); return client }
  const challenge = createHash("sha256").update(randomBytes(32).toString("base64url")).digest("base64url")
  const good = { response_type: "code", client_id: ID, redirect_uri: "https://claude.ai/cb", code_challenge: challenge, code_challenge_method: "S256", scope: "read:events", state: "abc", resource: "https://www.benevol.app/api/mcp" }
  const run = (p: Record<string, string | undefined>) => checkAuthorizeRequest(p, "https://www.benevol.app/api/mcp", "https://www.benevol.app", resolve)

  it("accepts a well-formed request", async () => {
    expect(await run(good)).toMatchObject({ kind: "ok", redirectUri: "https://claude.ai/cb", scopes: ["read:events"], state: "abc" })
  })
  it("shows the error on our page, never redirects, while client or redirect URI is not trusted", async () => {
    expect((await run({ ...good, client_id: undefined })).kind).toBe("show-error")
    expect((await run({ ...good, client_id: "https://evil.example/m" })).kind).toBe("show-error")
    expect((await run({ ...good, redirect_uri: "https://evil.example/cb" })).kind).toBe("show-error")
  })
  it("sends other errors back to the client with state and issuer", async () => {
    const r = await run({ ...good, code_challenge_method: "plain" })
    expect(r.kind).toBe("redirect")
    if (r.kind === "redirect") {
      const u = new URL(r.to)
      expect(u.origin + u.pathname).toBe("https://claude.ai/cb")
      expect(u.searchParams.get("error")).toBe("invalid_request")
      expect(u.searchParams.get("state")).toBe("abc")
      expect(u.searchParams.get("iss")).toBe("https://www.benevol.app")
    }
    expect((await run({ ...good, response_type: "token" })).kind).toBe("redirect")
    expect((await run({ ...good, code_challenge: undefined })).kind).toBe("redirect")
    expect((await run({ ...good, resource: "https://evil.example/mcp" })).kind).toBe("redirect")
  })
})

describe("clients pre-registered by the operator", () => {
  const one = JSON.stringify([{ client_id: "claude-code-test", client_name: "Claude Code", redirect_uris: ["http://localhost/callback"] }])
  it("reads a valid list, never fetches it, and keeps the loopback port rule", async () => {
    const clients = preregisteredClients(one)
    expect(clients.get("claude-code-test")).toMatchObject({ clientName: "Claude Code", redirectUris: ["http://localhost/callback"] })
    vi.stubEnv("MCP_PREREGISTERED_CLIENTS", one)
    const neverFetch = (async () => { throw new Error("must not fetch") }) as never
    expect((await resolveMcpClient("claude-code-test", neverFetch)).clientId).toBe("claude-code-test")
    vi.unstubAllEnvs()
  })
  it("ignores the whole list when any entry is invalid, or when it is not JSON", () => {
    expect(preregisteredClients(undefined).size).toBe(0)
    expect(preregisteredClients("not json").size).toBe(0)
    for (const bad of [
      [{ client_id: "https://claude.ai/m", redirect_uris: ["https://claude.ai/cb"] }],
      [{ client_id: "ok-client", redirect_uris: ["http://evil.example/cb"] }],
      [{ client_id: "ok-client", redirect_uris: ["https://a.example/cb"] }, { client_id: "X", redirect_uris: ["https://a.example/cb"] }],
    ]) expect(preregisteredClients(JSON.stringify(bad)).size, JSON.stringify(bad)).toBe(0)
  })
  it("names a client without a declared name by its id", () => {
    expect(preregisteredClients(JSON.stringify([{ client_id: "test-client", redirect_uris: ["https://a.example/cb"] }])).get("test-client")?.clientName).toBe("test-client")
  })
})

describe("client publisher on the consent screen", () => {
  it("is the host of a metadata document address", () => {
    expect(clientPublisher("https://claude.ai/oauth/mcp-client.json")).toBe("claude.ai")
  })
  it("is null for a pre-registered client, whose id is not an address (regression: the page crashed)", () => {
    expect(clientPublisher("claude-code")).toBeNull()
  })
})

describe("link to the assistants page in Paramètres", () => {
  it("is hidden from an organisation outside the beta, even with the capability open", () => {
    expect(mcpAssistantsLinkVisible(false, false, true)).toBe(false)
  })
  it("is shown to an organisation that may adopt the capability, or already has the assistants on", () => {
    expect(mcpAssistantsLinkVisible(false, true, true)).toBe(true)
    expect(mcpAssistantsLinkVisible(true, false, true)).toBe(true)
  })
  it("is hidden while the platform connector is closed", () => {
    expect(mcpAssistantsLinkVisible(true, true, false)).toBe(false)
  })
})

describe("owner's switch in the beta (aiAssistants)", () => {
  it("keeps the switch of an organisation already on, whatever the beta", () => {
    expect(mcpSwitchOffer(true, false, false)).toBe("switch")
  })
  it("offers the switch only while the organisation may adopt the capability", () => {
    expect(mcpSwitchOffer(false, true, true)).toBe("switch")
    expect(mcpSwitchOffer(false, false, true)).toBe("join_beta")
    expect(mcpSwitchOffer(false, false, false)).toBe("unavailable")
  })
})


describe("scopes offered", () => {
  it("knows the message-draft right of lot 4, never a right with no tool (checked against TOOL_SCOPES in the routes test)", () => {
    expect(parseScopes("read:events draft:messages send:messages")).toEqual(["read:events", "draft:messages"])
    expect(effectiveScopes(["read:events", "draft:messages"], ["read:events"])).toEqual(["read:events"])
    expect(MCP_PERSONAL_SCOPES).not.toContain("draft:messages")
    expect(MCP_DEFAULT_SCOPES).not.toContain("draft:messages")
  })
})

describe("production configuration of pre-registered clients", () => {
  it("deploy.yml registers Claude Code with loopback redirects only, in a form the server accepts", async () => {
    const { readFileSync } = await import("node:fs")
    const line = readFileSync(".github/workflows/deploy.yml", "utf8").split("\n").find((l) => l.trim().startsWith("MCP_PREREGISTERED_CLIENTS:"))!
    const value = line.slice(line.indexOf("'") + 1, line.lastIndexOf("'"))
    const clients = preregisteredClients(value)
    expect([...clients.keys()]).toEqual(["claude-code"])
    expect(clients.get("claude-code")!.redirectUris.every((u) => /^http:\/\/(localhost|127\.0\.0\.1)\//.test(u))).toBe(true)
  })
})

describe("SSRF guard, IPv6 forms that reach IPv4 (security review F3)", () => {
  it("refuses local-use NAT64 and decodes IPv4-translated addresses", () => {
    expect(isForbiddenAddress("64:ff9b:1::a00:1")).toBe(true)
    expect(isForbiddenAddress("::ffff:0:10.0.0.1")).toBe(true)
    expect(isForbiddenAddress("::ffff:0:127.0.0.1")).toBe(true)
    expect(isForbiddenAddress("::ffff:0:8.8.8.8")).toBe(false)
  })
})

describe("consent for an assistant already authorised", () => {
  it("lists as kept the earlier scopes not asked again, in canonical order", () => {
    expect(keptScopes(["read:events"], ["draft:messages", "read:events", "read:registrations"])).toEqual(["read:registrations", "draft:messages"])
    expect(keptScopes(["read:events"], [])).toEqual([])
    expect(keptScopes(["read:events"], ["unknown:scope"])).toEqual([])
  })

  it("grants the request plus the kept scopes the grant still holds, never more than shown", () => {
    expect(consentScopes(["read:events"], ["draft:messages"], ["draft:messages", "read:answers"])).toEqual(["read:events", "draft:messages"])
    expect(consentScopes(["read:events"], ["draft:messages"], [])).toEqual(["read:events"])
    expect(consentScopes(["read:events"], [], ["draft:messages"])).toEqual(["read:events"])
    expect(consentScopes(["propose:changes", "read:events"], ["read:events"], ["read:events"])).toEqual(["read:events", "propose:changes"])
  })
})


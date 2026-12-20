// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, it, expect, vi } from "vitest"
import { MCP_DEFAULT_SCOPES, MCP_SCOPES } from "../mcp-oauth"
import {
  NO_STORE,
  authorizationServerMetadata,
  insufficientScope,
  mcpEndpoints,
  notFound,
  protectedResourceMetadata,
  readBodyLimited,
  servesMcp,
  unauthorizedChallenge,
} from "../mcp-http"

/** Addresses and HTTP answers shared by the organiser MCP connector's routes (#1742, lot 2). */

const BASE = "https://www.example.org"
const ROOT = "https://www.example.org"

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", BASE)
  vi.stubEnv("SITE_NAME", "")
})

afterEach(() => {
  vi.unstubAllEnvs()
})

const request = (host: string | null, headers: Record<string, string> = {}) =>
  new Request("https://ignored.invalid/api/mcp", { headers: { ...(host ? { host } : {}), ...headers } })

describe("servesMcp", () => {
  it("serves the site's own host, with or without www and a port", () => {
    expect(servesMcp(request("example.org"))).toBe(true)
    expect(servesMcp(request("www.example.org"))).toBe(true)
    expect(servesMcp(request("example.org:443"))).toBe(true)
  })

  it("refuses an unknown host and a lookalike suffix", () => {
    expect(servesMcp(request("evil.test"))).toBe(false)
    expect(servesMcp(request("notexample.org"))).toBe(false)
  })

  it("refuses a request the proxy tagged with an organisation slug", () => {
    expect(servesMcp(request("example.org", { "x-org-slug": "village" }))).toBe(false)
  })

  it("refuses a request without a host header", () => {
    expect(servesMcp(request(null))).toBe(false)
  })

  it("on a local install accepts localhost and its subdomains only", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000")
    expect(servesMcp(request("localhost:3000"))).toBe(true)
    expect(servesMcp(request("village.localhost:3000"))).toBe(true)
    expect(servesMcp(request("example.org"))).toBe(false)
  })
})

describe("mcpEndpoints", () => {
  it("derives every address from the apex base", () => {
    expect(mcpEndpoints(ROOT)).toEqual({
      issuer: ROOT,
      resource: `${ROOT}/api/mcp`,
      resourceMetadata: `${ROOT}/.well-known/oauth-protected-resource/api/mcp`,
      authorization: `${ROOT}/admin/assistants/autoriser`,
      token: `${ROOT}/api/oauth/token`,
      revocation: `${ROOT}/api/oauth/revoke`,
      documentation: `${ROOT}/doc/assistants-ia`,
    })
  })

  it("drops trailing slashes of the base", () => {
    expect(mcpEndpoints(`${ROOT}///`).issuer).toBe(ROOT)
    expect(mcpEndpoints(`${ROOT}/`).token).toBe(`${ROOT}/api/oauth/token`)
  })

  it("defaults to the configured address", () => {
    expect(mcpEndpoints().issuer).toBe(BASE)
  })
})

describe("protectedResourceMetadata (RFC 9728)", () => {
  it("names the resource, its authorisation server and the header bearer method", () => {
    const m = protectedResourceMetadata(ROOT)
    expect(m).toMatchObject({
      resource: `${ROOT}/api/mcp`,
      authorization_servers: [ROOT],
      bearer_methods_supported: ["header"],
      resource_documentation: `${ROOT}/doc/assistants-ia`,
    })
    expect(m.scopes_supported).toEqual([...MCP_SCOPES])
    expect(m.resource_name).toBe("example.org")
  })

  it("returns a copy of the scopes, not the shared constant", () => {
    expect(protectedResourceMetadata(ROOT).scopes_supported).not.toBe(MCP_SCOPES)
  })

  it("uses the instance's own name when it sets one", () => {
    vi.stubEnv("SITE_NAME", "Bénévoles du village")
    expect(protectedResourceMetadata(ROOT).resource_name).toBe("Bénévoles du village")
  })
})

describe("authorizationServerMetadata (RFC 8414)", () => {
  const m = authorizationServerMetadata(ROOT)

  it("points to the authorisation, token and revocation endpoints", () => {
    expect(m.issuer).toBe(ROOT)
    expect(m.authorization_endpoint).toBe(`${ROOT}/admin/assistants/autoriser`)
    expect(m.token_endpoint).toBe(`${ROOT}/api/oauth/token`)
    expect(m.revocation_endpoint).toBe(`${ROOT}/api/oauth/revoke`)
    expect(m.service_documentation).toBe(`${ROOT}/doc/assistants-ia`)
  })

  it("supports the code flow with S256 PKCE and public clients only", () => {
    expect(m.response_types_supported).toEqual(["code"])
    expect(m.grant_types_supported).toEqual(["authorization_code", "refresh_token"])
    expect(m.code_challenge_methods_supported).toEqual(["S256"])
    expect(m.token_endpoint_auth_methods_supported).toEqual(["none"])
    expect(m.revocation_endpoint_auth_methods_supported).toEqual(["none"])
  })

  it("announces client metadata documents and has no registration endpoint", () => {
    expect(m.client_id_metadata_document_supported).toBe(true)
    expect(m.authorization_response_iss_parameter_supported).toBe(true)
    expect(m).not.toHaveProperty("registration_endpoint")
    expect(m.scopes_supported).toEqual([...MCP_SCOPES])
  })
})

describe("NO_STORE and notFound", () => {
  it("forbids any caching", () => {
    expect(NO_STORE).toEqual({ "Cache-Control": "no-store", Pragma: "no-cache" })
  })

  it("answers an empty 404 that is not cached", async () => {
    const res = notFound()
    expect(res.status).toBe(404)
    expect(res.headers.get("Cache-Control")).toBe("no-store")
    expect(await res.text()).toBe("")
  })
})

describe("unauthorizedChallenge", () => {
  it("answers 401 with the discovery challenge and the default scope", async () => {
    const res = unauthorizedChallenge(ROOT)
    expect(res.status).toBe(401)
    expect(res.headers.get("WWW-Authenticate")).toBe(
      `Bearer resource_metadata="${ROOT}/.well-known/oauth-protected-resource/api/mcp", scope="${MCP_DEFAULT_SCOPES.join(" ")}"`,
    )
    expect(res.headers.get("Cache-Control")).toBe("no-store")
    expect(res.headers.get("Pragma")).toBe("no-cache")
    expect(await res.json()).toEqual({ error: "unauthorized", error_description: "Authorization required" })
  })

  it("adds the invalid_token error to the challenge and the body", async () => {
    const res = unauthorizedChallenge(ROOT, "invalid_token")
    expect(res.headers.get("WWW-Authenticate")).toMatch(/, error="invalid_token"$/)
    expect((await res.json()).error).toBe("invalid_token")
  })
})

describe("insufficientScope", () => {
  it("answers 403 asking for the union of scopes, with the discovery address", async () => {
    const res = insufficientScope(["read:events", "read:registrations"], ROOT)
    expect(res.status).toBe(403)
    expect(res.headers.get("WWW-Authenticate")).toBe(
      `Bearer error="insufficient_scope", scope="read:events read:registrations", resource_metadata="${ROOT}/.well-known/oauth-protected-resource/api/mcp"`,
    )
    expect(res.headers.get("Cache-Control")).toBe("no-store")
    expect(await res.json()).toEqual({ error: "insufficient_scope", error_description: "This tool needs more rights" })
  })
})

describe("readBodyLimited", () => {
  const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
    new Request("https://example.org/api/mcp", { method: "POST", body, headers })

  it("returns the text of a body within the limit", async () => {
    expect(await readBodyLimited(post('{"jsonrpc":"2.0"}'), 100)).toBe('{"jsonrpc":"2.0"}')
  })

  it("accepts a body of exactly the limit", async () => {
    expect(await readBodyLimited(post("abcd"), 4)).toBe("abcd")
  })

  it("returns an empty string when there is no body", async () => {
    expect(await readBodyLimited(new Request("https://example.org/api/mcp"), 10)).toBe("")
  })

  it("refuses from the declared length without reading the body", async () => {
    const req = post("tiny", { "content-length": "5000" })
    const getReader = vi.spyOn(req.body as ReadableStream, "getReader")
    expect(await readBodyLimited(req, 100)).toBeNull()
    expect(getReader).not.toHaveBeenCalled()
  })

  it("refuses a length header that is not a number", async () => {
    expect(await readBodyLimited(post("x", { "content-length": "abc" }), 100)).toBeNull()
  })

  it("counts the bytes while reading when the length is missing or understated, and cancels the stream", async () => {
    const cancel = vi.fn()
    const chunks = ["12345", "67890", "never read"]
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode(chunks.shift() ?? ""))
      },
      cancel,
    }, { highWaterMark: 0 })
    const req = { headers: new Headers({ "content-length": "3" }), body: stream } as unknown as Request
    expect(await readBodyLimited(req, 8)).toBeNull()
    expect(cancel).toHaveBeenCalled()
  })

  it("counts bytes, not characters, and joins several chunks", async () => {
    // « é » is two bytes in UTF-8: four characters, five bytes.
    expect(await readBodyLimited(post("été "), 4)).toBeNull()
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("Dupont, "))
        controller.enqueue(new TextEncoder().encode("Marie"))
        controller.close()
      },
    })
    const req = { headers: new Headers(), body: stream } as unknown as Request
    expect(await readBodyLimited(req, 100)).toBe("Dupont, Marie")
  })
})

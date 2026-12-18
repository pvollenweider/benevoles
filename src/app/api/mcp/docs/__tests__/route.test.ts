import { beforeEach, describe, expect, it, vi } from "vitest"
import { mcpTestSources } from "@/lib/__tests__/mcp-test-sources"

const rateLimit = vi.fn()
vi.mock("@/lib/rate-limit", () => ({ rateLimit: (...args: unknown[]) => rateLimit(...args), getClientIp: () => "203.0.113.7" }))
vi.mock("@/lib/llms-sources", () => ({ loadLlmsSources: () => mcpTestSources() }))

import { DELETE, GET, POST } from "../route"

const HOST = "www.benevol.app"
const call = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request(`https://${HOST}/api/mcp/docs`, {
    method: "POST",
    headers: { host: HOST, "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }))
const rpc = (method: string, params: unknown = {}, id = 1) => ({ jsonrpc: "2.0", id, method, params })
const tool = (name: string, args: unknown = {}) => rpc("tools/call", { name, arguments: args })

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", `https://${HOST}`)
  rateLimit.mockReset()
  rateLimit.mockResolvedValue({ ok: true, remaining: 59, retryAfter: 0 })
})

describe("POST /api/mcp/docs", () => {
  it("answers initialize with the server's name and no session", async () => {
    const res = await call(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } }))
    expect(res.status).toBe(200)
    expect(res.headers.get("mcp-session-id")).toBeNull()
    const json = await res.json()
    expect(json.result.serverInfo.name).toBe("benevol-app-docs")
    expect(json.result.capabilities.tools).toBeDefined()
  })

  it("lists three read-only tools, each with a title", async () => {
    const json = await (await call(rpc("tools/list"))).json()
    const tools = json.result.tools as { name: string; title?: string; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }[]
    expect(tools.map((t) => t.name).sort()).toEqual(["list_pages", "read_page", "search_documentation"])
    for (const t of tools) {
      expect(t.title, t.name).toBeTruthy()
      expect(t.annotations?.readOnlyHint, t.name).toBe(true)
      expect(t.annotations?.destructiveHint, t.name).toBe(false)
      expect(t.name.length).toBeLessThanOrEqual(64)
    }
  })

  it("searches, then reads a page", async () => {
    const found = await (await call(tool("search_documentation", { query: "tarifs" }))).json()
    const hits = JSON.parse(found.result.content[0].text)
    expect(hits[0].path).toBe("/tarifs")
    expect(hits[0].url).toBe(`https://${HOST}/tarifs`)
    const page = await (await call(tool("read_page", { path: hits[0].path }))).json()
    expect(page.result.isError).toBeUndefined()
    expect(page.result.content[0].text).toContain("# ")
  })

  it("lists pages, optionally by kind", async () => {
    const all = JSON.parse((await (await call(tool("list_pages"))).json()).result.content[0].text)
    const guides = JSON.parse((await (await call(tool("list_pages", { kind: "guide" }))).json()).result.content[0].text)
    expect(all.length).toBeGreaterThan(guides.length)
    expect(guides.every((p: { kind: string }) => p.kind === "guide")).toBe(true)
  })

  it("says not found for a private or unknown path, without reading anything else", async () => {
    for (const path of ["/admin", "/api/admin/events", "/doc/../../.env", "https://evil.example/tarifs"]) {
      const json = await (await call(tool("read_page", { path }))).json()
      expect(json.result.isError, path).toBe(true)
    }
  })

  it("refuses arguments outside the schema", async () => {
    const json = await (await call(tool("search_documentation", { query: "x".repeat(500) }))).json()
    expect(json.result?.isError ?? Boolean(json.error)).toBe(true)
  })

  it("answers 404 on an organisation's host, staging and an unknown host", async () => {
    expect((await call(rpc("tools/list"), { "x-org-slug": "club" })).status).toBe(404)
    expect((await call(rpc("tools/list"), { host: "staging.benevol.app" })).status).toBe(404)
    expect((await call(rpc("tools/list"), { host: "evil.example" })).status).toBe(404)
  })

  it("answers 429 with Retry-After over the limit, counted per address on its own route key", async () => {
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, retryAfter: 42 })
    const res = await call(rpc("tools/list"))
    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).toBe("42")
    expect(rateLimit).toHaveBeenCalledWith("203.0.113.7", "mcp_docs", 60, 60_000)
  })

  it("refuses a body that is too large or not JSON", async () => {
    expect((await call("x".repeat(20_000))).status).toBe(413)
    const bad = await call("{not json")
    expect(bad.status).toBe(400)
    expect((await bad.json()).error.code).toBe(-32700)
  })

  it("refuses a JSON-RPC batch, so one request is one call under the per-address limit (audit A2)", async () => {
    const res = await call([tool("search_documentation", { query: "liste" }), tool("search_documentation", { query: "créneau" }), rpc("tools/list")])
    expect(res.status).toBe(400)
    expect((await res.json()).error.code).toBe(-32600)
  })
  it("stops reading a streamed body without a length as soon as it passes the limit (security review F2)", async () => {
    let pulled = 0
    const chunk = new TextEncoder().encode("x".repeat(4096))
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++
        if (pulled > 1000) controller.close()
        else controller.enqueue(chunk)
      },
    })
    const req = new Request(`https://${HOST}/api/mcp/docs`, {
      method: "POST",
      headers: { host: HOST, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body,
      duplex: "half",
    } as RequestInit)
    expect((await POST(req)).status).toBe(413)
    // 16 KB is four or five chunks: far from the 4 MB the stream would give.
    expect(pulled).toBeLessThan(10)
  })
  it("offers no stream and no session to end", () => {
    expect(GET().status).toBe(405)
    expect(DELETE().status).toBe(405)
    expect(GET().headers.get("allow")).toBe("POST")
  })
})

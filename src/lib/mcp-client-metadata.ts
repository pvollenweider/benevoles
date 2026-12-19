// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import dns from "node:dns/promises"
import net from "node:net"
import { Agent, fetch as undiciFetch } from "undici"
import { isRegistrableRedirectUri } from "@/lib/mcp-oauth"

/**
 * OAuth clients of the organiser MCP connector (#1742, lot 2), identified by a Client ID Metadata
 * Document (CIMD): the client ID is an HTTPS URL that serves the client's metadata. No dynamic
 * registration. Fetching a URL chosen by a third party is a server-side request forgery risk, so:
 * HTTPS only, no private, loopback, link-local or metadata address (checked again at connection
 * time, against DNS rebinding), no redirect followed, 3 seconds, 16 KB, then cached.
 */

export type McpClient = { clientId: string; clientName: string; redirectUris: string[] }

export class McpClientError extends Error {}

const FETCH_TIMEOUT_MS = 3000
const MAX_DOCUMENT_BYTES = 16 * 1024
const CACHE_MS = 10 * 60_000
const CACHE_MAX_ENTRIES = 200

/**
 * Addresses a metadata document must never be fetched from: everything that is not a public unicast
 * address. IPv6 forms that embed an IPv4 address (mapped, compatible, NAT64, 6to4) are decoded and
 * checked as that IPv4 address; any other IPv6 address must be global unicast (2000::/3, an allow
 * list), less the special ranges inside it (audit E7). Teredo, site-local, unique-local, link-local,
 * multicast and documentation ranges are refused outright.
 */
const BLOCKED = new net.BlockList()
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) BLOCKED.addSubnet(network, prefix, "ipv4")
for (const [network, prefix] of [
  ["::", 128], ["::1", 128], ["2001::", 32], ["2001:db8::", 32], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
  // Special ranges inside 2000::/3: benchmarking, ORCHIDv2, documentation (RFC 9637).
  ["2001:2::", 48], ["2001:20::", 28], ["3fff::", 20],
  // Local-use NAT64 (RFC 8215): where its IPv4 sits depends on the network's own prefix length, so the whole range is refused.
  ["64:ff9b:1::", 48],
] as const) BLOCKED.addSubnet(network, prefix, "ipv6")
const GLOBAL_UNICAST = new net.BlockList()
GLOBAL_UNICAST.addSubnet("2000::", 3, "ipv6")

/** The IPv4 address an IPv6 address embeds, for the forms that route to IPv4; null otherwise. */
function embeddedIpv4(ipv6: string): string | null {
  const groups = expandIpv6(ipv6)
  if (!groups) return null
  const v4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
  const zero = (from: number, to: number) => groups.slice(from, to).every((g) => g === 0)
  if (zero(0, 5) && (groups[5] === 0xffff || groups[5] === 0)) return v4(groups[6], groups[7]) // ::ffff:a.b.c.d, ::a.b.c.d
  if (zero(0, 4) && groups[4] === 0xffff && groups[5] === 0) return v4(groups[6], groups[7]) // IPv4-translated ::ffff:0:a.b.c.d (SIIT)
  if (groups[0] === 0x64 && groups[1] === 0xff9b && zero(2, 6)) return v4(groups[6], groups[7]) // NAT64 64:ff9b::/96
  if (groups[0] === 0x2002) return v4(groups[1], groups[2]) // 6to4 2002::/16
  return null
}

function expandIpv6(ip: string): number[] | null {
  let text = ip.toLowerCase().split("%", 1)[0]
  // An embedded IPv4 (::ffff:1.2.3.4) is the last group, after the last colon.
  const last = text.slice(text.lastIndexOf(":") + 1)
  if (/^\d+\.\d+\.\d+\.\d+$/.test(last)) {
    const parts = last.split(".").map(Number)
    text = text.slice(0, -last.length) + `${((parts[0] << 8) | parts[1]).toString(16)}:${((parts[2] << 8) | parts[3]).toString(16)}`
  }
  const [head, tail] = text.split("::")
  const h = head ? head.split(":") : []
  const tl = tail !== undefined && tail ? tail.split(":") : []
  const missing = 8 - h.length - tl.length
  if (text.includes("::") ? missing < 0 : h.length !== 8) return null
  const all = [...h, ...Array(text.includes("::") ? missing : 0).fill("0"), ...tl].map((g) => Number.parseInt(g, 16))
  return all.length === 8 && all.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? all : null
}

export function isForbiddenAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return BLOCKED.check(ip, "ipv4")
  if (!net.isIPv6(ip)) return true
  const v4 = embeddedIpv4(ip)
  if (v4 !== null) return isForbiddenAddress(v4)
  return !GLOBAL_UNICAST.check(ip, "ipv6") || BLOCKED.check(ip, "ipv6")
}

/**
 * The server's own public addresses: those of the site's host (NEXT_PUBLIC_APP_URL). A metadata
 * document is never fetched from them, so the fetch cannot reach the reverse proxy in front of this
 * server, nor a site it serves next to ours, from an address inside it (audit E7). Looked up once
 * per CACHE_MS; when the lookup fails the list is empty and the other checks still apply.
 */
let own: { addresses: Set<string>; until: number } | null = null
export async function ownAddresses(lookup: (host: string) => Promise<{ address: string }[]> = (h) => dns.lookup(h, { all: true, verbatim: true }), appUrl = process.env.NEXT_PUBLIC_APP_URL): Promise<Set<string>> {
  if (own && own.until > Date.now()) return own.addresses
  let addresses = new Set<string>()
  try {
    if (appUrl) addresses = new Set((await lookup(new URL(appUrl).hostname)).map((a) => normaliseAddress(a.address)))
  } catch {
    addresses = new Set()
  }
  own = { addresses, until: Date.now() + CACHE_MS }
  return addresses
}

/**
 * One spelling per address, so the same address written two ways compares equal: an IPv6 form that
 * embeds an IPv4 address (mapped, compatible, NAT64, 6to4) becomes that IPv4 address, any other
 * IPv6 its expanded form. Applied to both sides of the own-address check.
 */
function normaliseAddress(ip: string): string {
  if (!net.isIPv6(ip)) return ip
  const v4 = embeddedIpv4(ip)
  if (v4 !== null) return v4
  const groups = expandIpv6(ip)
  return groups ? groups.map((g) => g.toString(16)).join(":") : ip.toLowerCase()
}

/** Whether a resolved address may serve a metadata document: public, and not this server's own. */
export function metadataAddressAllowed(ip: string, ownSet: ReadonlySet<string>): boolean {
  return !isForbiddenAddress(ip) && !ownSet.has(normaliseAddress(ip))
}

/** A client ID that may be fetched: an HTTPS URL with a path, no credentials, no fragment, not an IP literal of a forbidden range. */
export function clientIdUrl(clientId: string): URL {
  let url: URL
  try {
    url = new URL(clientId)
  } catch {
    throw new McpClientError("client_id must be a URL")
  }
  if (url.protocol !== "https:" || url.pathname === "/" || url.username || url.password || url.hash || url.port) {
    throw new McpClientError("client_id must be an https URL with a path, on the default port")
  }
  const host = url.hostname.replace(/^\[|\]$/g, "")
  if (net.isIP(host) && isForbiddenAddress(host)) throw new McpClientError("client_id points to a forbidden address")
  return url
}

/** The client a metadata document describes, checked: it names itself, and its redirect URIs are acceptable. */
export function parseClientMetadata(clientId: string, doc: unknown): McpClient {
  if (!doc || typeof doc !== "object") throw new McpClientError("client metadata is not an object")
  const d = doc as Record<string, unknown>
  if (d.client_id !== clientId) throw new McpClientError("client_id does not match the document's address")
  const uris = d.redirect_uris
  if (!Array.isArray(uris) || uris.length === 0 || uris.length > 20 || !uris.every((u) => typeof u === "string" && isRegistrableRedirectUri(u))) {
    throw new McpClientError("redirect_uris missing or not acceptable")
  }
  const method = d.token_endpoint_auth_method
  if (method !== undefined && method !== "none") throw new McpClientError("only public clients (token_endpoint_auth_method none) are accepted")
  const rawName = typeof d.client_name === "string" ? d.client_name : ""
  // Shown on the consent screen: printable text only, short.
  const clientName = rawName.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 80) || (URL.canParse(clientId) ? new URL(clientId).hostname : clientId)
  return { clientId, clientName, redirectUris: uris as string[] }
}

/**
 * Host that publishes a client's metadata document, shown on the consent screen; null for a client
 * the operator registered (`MCP_PREREGISTERED_CLIENTS`), whose identifier is never an address.
 */
export function clientPublisher(clientId: string): string | null {
  return URL.canParse(clientId) ? new URL(clientId).hostname : null
}

// Every connection resolves the host again and refuses a forbidden address.
const guardedAgent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      Promise.all([dns.lookup(hostname, { all: true, verbatim: true }), ownAddresses()]).then(([addresses, ownSet]) => {
        if (addresses.length === 0 || addresses.some((a) => !metadataAddressAllowed(a.address, ownSet))) {
          callback(new McpClientError("client metadata host resolves to a forbidden address"), "", 0)
          return
        }
        if ((options as { all?: boolean }).all) (callback as unknown as (e: null, a: typeof addresses) => void)(null, addresses)
        else callback(null, addresses[0].address, addresses[0].family)
      }, (error: Error) => callback(error, "", 0))
    },
  },
})

/**
 * Clients registered by the operator (RFC 7591 « pre-registration »), for clients that cannot publish
 * a metadata document (a desktop client, a test client): MCP_PREREGISTERED_CLIENTS, a JSON array of
 * { client_id, client_name, redirect_uris }. Their ids are never URLs, so they cannot shadow a
 * document. Read from the server's environment only; an invalid value is ignored as a whole.
 */
const PREREGISTERED_ID = /^[a-z0-9][a-z0-9-]{2,63}$/

export function preregisteredClients(raw: string | undefined = process.env.MCP_PREREGISTERED_CLIENTS): Map<string, McpClient> {
  const clients = new Map<string, McpClient>()
  if (!raw) return clients
  let list: unknown
  try {
    list = JSON.parse(raw)
  } catch {
    return clients
  }
  if (!Array.isArray(list) || list.length > 20) return clients
  for (const item of list) {
    const c = item as Record<string, unknown>
    if (typeof c?.client_id !== "string" || !PREREGISTERED_ID.test(c.client_id)) return new Map()
    try {
      clients.set(c.client_id, { ...parseClientMetadata(c.client_id, { ...c, client_id: c.client_id }) })
    } catch {
      return new Map()
    }
  }
  return clients
}

const cache = new Map<string, { client: McpClient; until: number }>()

/** The client behind a client ID, fetched (or from the cache). Throws McpClientError when it is not acceptable. */
export async function resolveMcpClient(clientId: string, fetchImpl: typeof undiciFetch = undiciFetch): Promise<McpClient> {
  const registered = preregisteredClients().get(clientId)
  if (registered) return registered
  const cached = cache.get(clientId)
  if (cached && cached.until > Date.now()) return cached.client
  const url = clientIdUrl(clientId)
  // An IP literal is not looked up at connection time: its own-address check is here.
  const literal = url.hostname.replace(/^\[|\]$/g, "")
  if (net.isIP(literal) && !metadataAddressAllowed(literal, await ownAddresses())) throw new McpClientError("client_id points to a forbidden address")
  let res: Awaited<ReturnType<typeof undiciFetch>>
  try {
    res = await fetchImpl(url, { dispatcher: guardedAgent, redirect: "manual", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { accept: "application/json" } })
  } catch (error) {
    throw new McpClientError(error instanceof McpClientError ? error.message : "client metadata could not be fetched")
  }
  if (res.status !== 200) throw new McpClientError(`client metadata answered ${res.status}`)
  const declared = Number(res.headers.get("content-length") ?? "0")
  if (declared > MAX_DOCUMENT_BYTES) throw new McpClientError("client metadata too large")
  const reader = res.body?.getReader()
  if (!reader) throw new McpClientError("client metadata is empty")
  const chunks: Uint8Array[] = []
  let size = 0
  // Reading the body can fail too, at the 3-second timeout or when the server cuts the connection:
  // that is a client that could not be identified, never a server error (audit E2).
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_DOCUMENT_BYTES) {
        await reader.cancel().catch(() => undefined)
        throw new McpClientError("client metadata too large")
      }
      chunks.push(value)
    }
  } catch (error) {
    throw error instanceof McpClientError ? error : new McpClientError("client metadata could not be read")
  }
  let doc: unknown
  try {
    doc = JSON.parse(Buffer.concat(chunks).toString("utf8"))
  } catch {
    throw new McpClientError("client metadata is not JSON")
  }
  const client = parseClientMetadata(clientId, doc)
  if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value as string)
  cache.set(clientId, { client, until: Date.now() + CACHE_MS })
  return client
}

/** For tests only. */
export function clearMcpClientCache(): void {
  cache.clear()
  own = null
}

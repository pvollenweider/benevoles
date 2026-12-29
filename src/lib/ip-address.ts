// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { isIP } from "node:net"

/**
 * Client addresses, in the two forms the app needs (SEC-002).
 *
 * - `canonicalIp`: one spelling per address, for an exact match (the sign-up block list). The same
 *   IPv6 address has many spellings (`2001:DB8::1`, `2001:db8:0:0:0:0:0:1`, an IPv4-mapped form),
 *   so comparing the raw text lets a blocked client slip through by changing the spelling.
 * - `rateLimitGroup`: the bucket a rate limit counts in. An IPv6 client usually holds a whole /64
 *   (a household or a phone), so keying on the full address gives it 2^64 fresh buckets and the
 *   limit stops limiting. An IPv4 address is its own bucket.
 *
 * No node:crypto and no database here, so both can be imported anywhere.
 */

/** The eight 16-bit groups of an IPv6 address already known to be valid, or null. */
function ipv6Groups(address: string): number[] | null {
  let text = address
  // An embedded IPv4 tail (`::ffff:1.2.3.4`) is two groups.
  const dot = text.lastIndexOf(".")
  if (dot >= 0) {
    const colon = text.lastIndexOf(":")
    const v4 = text.slice(colon + 1).split(".").map(Number)
    if (v4.length !== 4 || v4.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null
    text = `${text.slice(0, colon + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`
  }
  const halves = text.split("::")
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(":") : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : []
  const missing = 8 - head.length - tail.length
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail].map((g) => Number.parseInt(g, 16))
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null
}

/**
 * The one spelling of an address: dotted quad for IPv4 (an IPv4-mapped IPv6 address becomes its
 * IPv4 form), eight lowercase hex groups without zero padding for IPv6. Accepts a bracketed or
 * ported form and drops an IPv6 zone. Null when the text is not an IP address.
 */
export function canonicalIp(raw: string): string | null {
  let text = raw.trim().toLowerCase()
  if (text.startsWith("[")) {
    const end = text.indexOf("]")
    if (end < 0) return null
    text = text.slice(1, end)
  } else if (/^\d{1,3}(\.\d{1,3}){3}:\d{1,5}$/.test(text)) {
    text = text.slice(0, text.lastIndexOf(":"))
  }
  const zone = text.indexOf("%")
  if (zone >= 0) text = text.slice(0, zone)
  const kind = isIP(text)
  if (kind === 4) return text
  if (kind !== 6) return null
  const g = ipv6Groups(text)
  if (!g) return null
  if (g.slice(0, 5).every((n) => n === 0) && g[5] === 0xffff) {
    return `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`
  }
  return g.map((n) => n.toString(16)).join(":")
}

/**
 * The rate-limit bucket of an address: the /64 for IPv6 (written `2001:db8:1:2::/64`), the address
 * itself for IPv4. Text that is not an address (« unknown ») is returned as it is.
 */
export function rateLimitGroup(raw: string): string {
  const canonical = canonicalIp(raw)
  if (!canonical) return raw.trim()
  if (!canonical.includes(":")) return canonical
  return `${canonical.split(":").slice(0, 4).join(":")}::/64`
}

/**
 * Whether an address belongs to an internal network (private, loopback, link-local or shared
 * address space, RFC 1918, 6598, 4193 and 4291): never the address of a visitor coming from the
 * Internet. False for text that is not an address.
 */
export function isInternalAddress(raw: string): boolean {
  const address = canonicalIp(raw)
  if (!address) return false
  if (address.includes(":")) {
    const groups = address.split(":").map((g) => Number.parseInt(g, 16))
    return (groups[0] & 0xfe00) === 0xfc00 || (groups[0] & 0xffc0) === 0xfe80 || address === "0:0:0:0:0:0:0:1"
  }
  const [a, b] = address.split(".").map(Number)
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { canonicalIp, rateLimitGroup } from "../ip-address"

// SEC-002: an IPv6 client holds a whole /64, so a rate limit keyed on the full address gives it
// a fresh bucket per request, and an exact block-list match is dodged by respelling the address.
describe("canonicalIp", () => {
  it("gives one spelling to every form of the same IPv6 address", () => {
    const forms = ["2001:db8::1", "2001:DB8::1", "2001:db8:0:0:0:0:0:1", "2001:0db8:0000:0000:0000:0000:0000:0001", "[2001:db8::1]", "[2001:db8::1]:443", "2001:db8::1%eth0"]
    expect(new Set(forms.map(canonicalIp)).size).toBe(1)
    expect(canonicalIp("2001:db8::1")).toBe("2001:db8:0:0:0:0:0:1")
  })

  it("tells two different IPv6 addresses apart", () => {
    expect(canonicalIp("2001:db8::1")).not.toBe(canonicalIp("2001:db8::2"))
    expect(canonicalIp("2001:db8:0:1::1")).not.toBe(canonicalIp("2001:db8::1"))
  })

  it("turns an IPv4-mapped IPv6 address into the IPv4 one, so a client cannot show two faces", () => {
    expect(canonicalIp("::ffff:203.0.113.7")).toBe("203.0.113.7")
    expect(canonicalIp("::ffff:cb00:7107")).toBe("203.0.113.7")
    expect(canonicalIp("0:0:0:0:0:ffff:203.0.113.7")).toBe("203.0.113.7")
  })

  it("keeps IPv4 as it is, and drops a port", () => {
    expect(canonicalIp("203.0.113.7")).toBe("203.0.113.7")
    expect(canonicalIp("203.0.113.7:51234")).toBe("203.0.113.7")
  })

  it("refuses what is not an address", () => {
    for (const bad of ["unknown", "", "999.1.1.1", "2001:db8::1::2", "2001:db8:::1", "1.2.3", "[2001:db8::1", "::g"]) expect(canonicalIp(bad)).toBeNull()
  })
})

describe("rateLimitGroup", () => {
  it("puts every address of one /64 in one bucket", () => {
    const a = rateLimitGroup("2001:db8:1:2:aaaa:bbbb:cccc:dddd")
    const b = rateLimitGroup("2001:db8:1:2::1")
    const c = rateLimitGroup("2001:DB8:1:2:ffff:ffff:ffff:ffff")
    expect(a).toBe("2001:db8:1:2::/64")
    expect(b).toBe(a)
    expect(c).toBe(a)
  })

  it("keeps two /64 apart, so one household does not use up another's budget", () => {
    expect(rateLimitGroup("2001:db8:1:2::1")).not.toBe(rateLimitGroup("2001:db8:1:3::1"))
  })

  it("leaves IPv4 alone, and an IPv4-mapped address joins its IPv4 bucket", () => {
    expect(rateLimitGroup("203.0.113.7")).toBe("203.0.113.7")
    expect(rateLimitGroup("::ffff:203.0.113.7")).toBe("203.0.113.7")
  })

  it("returns text that is not an address unchanged", () => {
    expect(rateLimitGroup("unknown")).toBe("unknown")
  })
})

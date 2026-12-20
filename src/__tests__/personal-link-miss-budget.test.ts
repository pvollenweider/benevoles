// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"
import { TOKEN_MISS_LIMIT } from "@/lib/token-rate-limit"

// Every route that looks a personal link up shares one failed-lookup budget per client
// (src/lib/token-rate-limit.ts): misses on the link resend, the organisation link and push add up,
// and a client that used the budget up is refused even with a valid link, before any lookup.
// The real rate limiter runs here (in-memory store); each test uses its own address.
const m = vi.hoisted(() => ({ findFirst: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { registration: { findFirst: m.findFirst } } }))
vi.mock("@/lib/env", () => ({ env: {} }))
vi.mock("@/lib/token-vault", () => ({ registrationToken: { where: (t: string) => ({ editTokenHash: `h:${t}` }), reveal: () => "tok-clear" } }))
vi.mock("@/lib/notifications/outbox", () => ({ enqueueNotifications: vi.fn(), deliverAfterResponse: vi.fn() }))
vi.mock("@/lib/org-link", () => ({ ensureOrgLink: vi.fn() }))
vi.mock("@/lib/org-link-send", () => ({ sendOrgLinkNow: vi.fn() }))
vi.mock("next/headers", () => ({ headers: async () => new Headers() }))

let n = 0
const call = (url: string, method: string, ip: string, body?: unknown) =>
  new Request(`http://localhost${url}`, { method, headers: { "Content-Type": "application/json", "x-forwarded-for": ip }, body: body === undefined ? undefined : JSON.stringify(body) })
const params = (token: string) => ({ params: Promise.resolve({ token }) })

describe("personal links: one failed-lookup budget across routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    m.findFirst.mockResolvedValue(null)
  })

  it("adds up misses on resend, organisation link and push, then refuses a valid link before looking it up", async () => {
    const ip = `198.51.100.${++n}`
    const resend = (await import("@/app/api/public/registrations/[token]/resend-link/route")).POST
    const orgLink = (await import("@/app/api/public/registrations/[token]/org-link/route")).POST
    const push = await import("@/app/api/public/push/route")
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", auth: "a", p256dh: "p" }

    // Each route keeps its own limit (resend and organisation link share 10 per hour, push 10):
    // the misses are spread so none of those is what blocks.
    const misses = [
      ...Array.from({ length: 5 }, () => () => resend(call("/api/public/registrations/x/resend-link", "POST", ip), params(`bad-${Math.random()}`))),
      ...Array.from({ length: 5 }, () => () => orgLink(call("/api/public/registrations/x/org-link", "POST", ip), params(`bad-${Math.random()}`))),
      ...Array.from({ length: TOKEN_MISS_LIMIT - 10 }, () => () => push.DELETE(call("/api/public/push", "DELETE", ip, { editToken: `bad-${Math.random()}`, endpoint: sub.endpoint }))),
    ]
    for (const miss of misses) expect((await miss()).status).toBe(404)

    m.findFirst.mockClear()
    const blocked = await push.POST(call("/api/public/push", "POST", ip, { editToken: "valid", ...sub }))
    expect(blocked.status).toBe(429)
    expect(m.findFirst).not.toHaveBeenCalled()

    // Another address is not affected.
    m.findFirst.mockResolvedValue(null)
    expect((await resend(call("/api/public/registrations/x/resend-link", "POST", `203.0.113.${++n}`), params("bad"))).status).toBe(404)
  })

  it("does not count a request refused for its body: only a link that matched nothing is a miss", async () => {
    const ip = `198.51.100.${++n}`
    const push = await import("@/app/api/public/push/route")
    for (let i = 0; i < 9; i++) expect((await push.DELETE(call("/api/public/push", "DELETE", ip, { editToken: "x", endpoint: "not-a-url" }))).status).toBe(400)
    expect(m.findFirst).not.toHaveBeenCalled()
  })
})

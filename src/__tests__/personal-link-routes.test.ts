import { describe, it, expect, vi, beforeEach } from "vitest"

// The link's organisation, open: its links give data (src/lib/org-lifecycle.ts).
const OPEN_ORG = { active: true, suspendedAt: null }

// Personal links (#376): re-send from the personal page, request by email when the link is lost.

const m = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  rateLimit: vi.fn().mockResolvedValue({ ok: true }),
  enqueue: vi.fn().mockResolvedValue(["n1"]),
  deliver: vi.fn(),
  headers: vi.fn(),
  ensureOrgLink: vi.fn().mockResolvedValue({ token: "org-token", issuedAt: null }),
  sendOrgLinkNow: vi.fn().mockResolvedValue("sent"),
}))
vi.mock("@/lib/prisma", () => ({ prisma: { registration: { findFirst: m.findFirst, findMany: m.findMany, updateMany: m.updateMany } } }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit: m.rateLimit, isRateLimited: async () => false, getClientIp: () => "1.2.3.4" }))
vi.mock("@/lib/notifications/outbox", () => ({ enqueueNotifications: m.enqueue, deliverAfterResponse: m.deliver }))
vi.mock("@/lib/token-vault", () => ({ registrationToken: { where: (t: string) => ({ editTokenHash: `h:${t}` }), reveal: () => "tok-clear" } }))
vi.mock("next/headers", () => ({ headers: m.headers }))
vi.mock("@/lib/org-link", () => ({ ensureOrgLink: m.ensureOrgLink }))
vi.mock("@/lib/org-link-send", () => ({ sendOrgLinkNow: m.sendOrgLinkNow }))

const reg = {
  id: "r1", eventId: "e1", volunteerId: "v1", editTokenHash: "h", editTokenEnc: null, editTokenLegacy: null,
  volunteer: { firstName: "A", lastName: "B", email: "a@x.ch" },
  event: { id: "e1", title: "Fête", organizationId: "org-a", organization: { id: "org-a", name: "Asso", ...OPEN_ORG, slug: "org" } },
}

describe("POST /api/public/registrations/[token]/resend-link", () => {
  beforeEach(() => { vi.clearAllMocks(); m.rateLimit.mockResolvedValue({ ok: true }); m.updateMany.mockResolvedValue({ count: 1 }) })

  it("re-sends the link of a live registration, stamps linkEmailedAt, delivers after the response", async () => {
    m.findFirst.mockResolvedValue(reg)
    const { POST } = await import("@/app/api/public/registrations/[token]/resend-link/route")
    const res = await POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ token: "t" }) })
    expect(res.status).toBe(200)
    expect(m.findFirst.mock.calls[0][0].where).toMatchObject({ editTokenHash: "h:t", status: { in: ["active", "waiting", "offered", "requested"] } })
    expect(m.enqueue).toHaveBeenCalledWith([expect.objectContaining({ kind: "registration_link_resend", organizationId: "org-a", recipient: { email: "a@x.ch", name: "A B" } })])
    expect(m.updateMany).toHaveBeenCalledWith({ where: { volunteerId: "v1", eventId: "e1", status: { in: ["active", "waiting", "offered", "requested"] } }, data: { linkEmailedAt: expect.any(Date) } })
    expect(m.deliver).toHaveBeenCalledWith(["n1"])
  })

  it("404 for an unknown token, 429 when the volunteer already asked three times this hour", async () => {
    m.findFirst.mockResolvedValue(null)
    const { POST } = await import("@/app/api/public/registrations/[token]/resend-link/route")
    expect((await POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ token: "nope" }) })).status).toBe(404)

    m.findFirst.mockResolvedValue(reg)
    m.rateLimit.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false }) // ip ok, volunteer throttled
    const res = await POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ token: "t" }) })
    expect(res.status).toBe(429)
    expect(m.enqueue).not.toHaveBeenCalled()
  })
  it("sends nothing while the organisation is deactivated", async () => {
    m.findFirst.mockResolvedValue({ ...reg, event: { ...reg.event, organization: { ...reg.event.organization, active: false } } })
    const { POST } = await import("@/app/api/public/registrations/[token]/resend-link/route")
    const res = await POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ token: "t" }) })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ code: "org_unavailable" })
    expect(m.enqueue).not.toHaveBeenCalled()
    expect(m.updateMany).not.toHaveBeenCalled()
  })
})

describe("POST /api/public/registrations/link", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    m.rateLimit.mockResolvedValue({ ok: true })
    m.headers.mockResolvedValue(new Headers({ "x-org-slug": "org" }))
    m.ensureOrgLink.mockResolvedValue({ token: "org-token", issuedAt: null })
    m.sendOrgLinkNow.mockResolvedValue("sent")
  })

  const post = (body: unknown) => new Request("http://localhost/api/public/registrations/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

  it("answers the same whether the address is known or not, and sends ONE organisation email", async () => {
    m.findFirst.mockResolvedValue(reg)
    const { POST } = await import("@/app/api/public/registrations/link/route")
    const res = await POST(post({ email: "A@x.ch" }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.message).toMatch(/^Demande enregistrée\. Si une inscription existe/)
    const where = m.findFirst.mock.calls[0][0].where
    // Never for a deactivated or suspended organisation (src/lib/org-lifecycle.ts).
    expect(where.volunteer).toEqual({ email: { equals: "a@x.ch", mode: "insensitive" }, organization: { slug: "org", active: true, suspendedAt: null } })
    expect(m.ensureOrgLink).toHaveBeenCalledWith(expect.anything(), "v1", "org-a")
    expect(m.sendOrgLinkNow).toHaveBeenCalledTimes(1)
    expect(m.sendOrgLinkNow).toHaveBeenCalledWith(expect.objectContaining({
      kind: "org_personal_link",
      volunteer: expect.objectContaining({ id: "v1", email: "a@x.ch" }),
      organization: expect.objectContaining({ id: "org-a", name: "Asso", slug: "org" }),
      link: { token: "org-token", issuedAt: null },
    }))
    expect(JSON.stringify(body)).not.toContain("org-token")

    m.findFirst.mockResolvedValue(null)
    const unknown = await POST(post({ email: "nobody@x.ch" }))
    expect(unknown.status).toBe(200)
    expect((await unknown.json()).message).toMatch(/^Demande enregistrée\. Si une inscription existe/)
    expect(m.sendOrgLinkNow).toHaveBeenCalledTimes(1)
  })

  it("rejects a malformed address and sends nothing without the proxy header (a ?org= alone is ignored)", async () => {
    const { POST } = await import("@/app/api/public/registrations/link/route")
    // The form accepts an accent before the @, this check does not: the answer is in French (#648).
    for (const email of ["not-an-email", "léa@example.org", `${"a".repeat(200)}@x.ch`, undefined]) {
      const refused = await POST(post({ email }))
      expect(refused.status).toBe(400)
      expect((await refused.json()).error).toBe("Cette adresse email n'est pas acceptée. Vérifie qu'elle est écrite sans accent ni espace.")
    }
    m.headers.mockResolvedValue(new Headers())
    const spoof = new Request("http://localhost/api/public/registrations/link?org=other", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "a@x.ch" }) })
    expect((await POST(spoof)).status).toBe(200)
    expect(m.findFirst).not.toHaveBeenCalled()
  })
})

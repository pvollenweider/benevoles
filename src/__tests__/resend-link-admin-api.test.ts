import { describe, it, expect, vi, beforeEach } from "vitest"

// The admin « resend personal link » route (#597), through the outbox since #1844.

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))

const resendMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/admin-registration-actions", () => ({ resendManagementLinks: resendMock }))
vi.mock("@/lib/token-vault", () => ({ registrationToken: { reveal: () => "tok-clear" } }))

const registration = {
  id: "reg-1",
  status: "active",
  volunteerId: "vol-1",
  eventId: "evt-1",
  volunteer: { id: "vol-1", firstName: "Alice", lastName: "A", email: "alice@x.ch" },
  event: { id: "evt-1", title: "Festival", organizationId: "org-a", organization: { slug: "org" } },
}

const db = {
  registration: {
    findFirst: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
}

describe("POST /api/admin/registrations/[id]/resend-link (#1844)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    db.registration.findFirst.mockResolvedValue({ id: registration.id, status: registration.status })
    db.registration.findUniqueOrThrow.mockResolvedValue(registration)
    requireOrgSessionMock.mockResolvedValue({ db })
    resendMock.mockResolvedValue({ sent: 1, failed: 0, skipped: 0 })
  })

  it("queues the link through the outbox with the organisation's client, and answers success", async () => {
    const { POST } = await import("@/app/api/admin/registrations/[id]/resend-link/route")
    const res = await POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ id: "reg-1" }) })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(resendMock).toHaveBeenCalledWith(db, [{
      editToken: "tok-clear",
      volunteer: registration.volunteer,
      event: registration.event,
      organizationId: "org-a",
    }])
  })

  it("refuses without an address, queuing nothing", async () => {
    db.registration.findUniqueOrThrow.mockResolvedValue({ ...registration, volunteer: { ...registration.volunteer, email: null } })
    const { POST } = await import("@/app/api/admin/registrations/[id]/resend-link/route")
    const res = await POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ id: "reg-1" }) })
    expect(res.status).toBe(400)
    expect(resendMock).not.toHaveBeenCalled()
  })

  it("refuses a registration that is no longer active", async () => {
    db.registration.findFirst.mockResolvedValue({ id: registration.id, status: "cancelled" })
    const { POST } = await import("@/app/api/admin/registrations/[id]/resend-link/route")
    const res = await POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ id: "reg-1" }) })
    expect(res.status).toBe(409)
    expect(resendMock).not.toHaveBeenCalled()
  })
})

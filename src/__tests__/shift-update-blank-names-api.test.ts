// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))
vi.mock("@/lib/event-log", () => ({ logEvent: vi.fn(), adminActor: () => ({ type: "admin", id: "a" }) }))
vi.mock("@/lib/org-log", () => ({ logOrgEvent: vi.fn(), adminActor: () => ({ type: "admin", id: "a" }) }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/notifications", () => ({ sendNotification: vi.fn() }))
vi.mock("@/lib/env", () => ({ env: { AUTH_SECRET: "a".repeat(32) } }))
vi.mock("@/lib/member-address-revocation", () => ({ renewMemberLinks: vi.fn() }))
vi.mock("@/lib/notifications/outbox", async (orig) => ({ ...(await orig<typeof import("@/lib/notifications/outbox")>()), deliverAfterResponse: vi.fn() }))

const patch = (body: unknown) =>
  new Request("http://localhost/api/admin/shifts/s1", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
const params = { params: Promise.resolve({ id: "s1" }) }
const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
const shiftBase = { eventId: "evt-a", roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "10:00", endTime: "12:00", capacity: 2 }
const seriesBase = { eventId: "evt-a", roleName: "Bar", date: "2026-07-04", startTime: "10:00", endTime: "12:00", slotMinutes: 60, capacity: 2 }

async function errorOf(res: Response) {
  expect(res.status).toBe(400)
  return ((await res.json()) as { error: string }).error
}

// A shift refuses an empty or spaces-only poste name or label, on creation and on update (#1565).
describe("PATCH /api/admin/shifts/[id] with a blank poste name or label", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireOrgSessionMock.mockResolvedValue({ db: {}, session: { user: { id: "a", organizationId: "org-a" } } })
  })

  it.each(["", "   ", "\t"])("refuses the poste name %j", async (roleName) => {
    const { PATCH } = await import("@/app/api/admin/shifts/[id]/route")
    expect(await errorOf(await PATCH(patch({ roleName }), params))).toBe("Le nom du poste est obligatoire.")
  })

  it.each(["", "   ", "\t"])("refuses the label %j", async (label) => {
    const { PATCH } = await import("@/app/api/admin/shifts/[id]/route")
    expect(await errorOf(await PATCH(patch({ label }), params))).toBe("Le libellé du créneau est obligatoire.")
  })

  it("still caps the length of both", async () => {
    const { PATCH } = await import("@/app/api/admin/shifts/[id]/route")
    expect(await errorOf(await PATCH(patch({ roleName: "x".repeat(1000) }), params))).toMatch(/^Le nom du poste : .* au maximum\.$/)
  })
})

describe("shift creation with a blank poste name or label", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireOrgSessionMock.mockResolvedValue({ db: {}, session: { user: { id: "a", organizationId: "org-a" } } })
  })

  it.each(["", "   "])("POST /api/admin/shifts refuses the poste name %j", async (roleName) => {
    const { POST } = await import("@/app/api/admin/shifts/route")
    expect(await errorOf(await POST(post("/api/admin/shifts", { ...shiftBase, roleName })))).toBe("Le nom du poste est obligatoire.")
  })

  it.each(["", "   "])("POST /api/admin/shifts refuses the label %j", async (label) => {
    const { POST } = await import("@/app/api/admin/shifts/route")
    expect(await errorOf(await POST(post("/api/admin/shifts", { ...shiftBase, label })))).toBe("Le libellé du créneau est obligatoire.")
  })

  it.each(["", "   "])("POST /api/admin/shifts/series refuses the poste name %j", async (roleName) => {
    const { POST } = await import("@/app/api/admin/shifts/series/route")
    expect(await errorOf(await POST(post("/api/admin/shifts/series", { ...seriesBase, roleName })))).toBe("Le nom du poste est obligatoire.")
  })
})

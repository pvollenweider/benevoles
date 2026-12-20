// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

// A slug taken by another organisation between the route's checks and its write (#1858): the
// unique index refuses the write, and both rename routes answer 409 like their check, not a 500.
const m = vi.hoisted(() => ({
  orgGuard: vi.fn(),
  superGuard: vi.fn(),
  orgUpdate: vi.fn(),
  orgFindUnique: vi.fn(),
}))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: m.orgGuard, requireSuperAdmin: m.superGuard }))
vi.mock("@/lib/notifications/org-send-guard", () => ({ cancelPendingOutboxForOrganization: vi.fn() }))
vi.mock("@/lib/prisma", () => {
  const tx = {
    operatorLog: { create: vi.fn() },
    orgLog: { create: vi.fn() },
    organization: { update: m.orgUpdate, findUnique: m.orgFindUnique, findFirst: vi.fn().mockResolvedValue(null) },
    $queryRaw: vi.fn().mockResolvedValue([]),
    orgSlugHistory: { deleteMany: vi.fn(), create: vi.fn(), findFirst: vi.fn().mockResolvedValue(null) },
    adminUser: { findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
    mcpGrant: { deleteMany: vi.fn(async () => ({ count: 0 })) },
  }
  return { prisma: { ...tx, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } }
})

const uniqueViolation = Object.assign(new Error("Unique constraint failed on the fields: (`slug`)"), { code: "P2002" })
const json = (body: unknown) => new Request("http://localhost/x", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

beforeEach(() => {
  vi.clearAllMocks()
  m.orgGuard.mockResolvedValue({ organizationId: "org-1", db: {}, session: {} })
  m.superGuard.mockResolvedValue({ db: {}, session: { user: { id: "sa-1", role: "super_admin", name: "Opérateur", email: "ops@example.org" } } })
  m.orgFindUnique.mockResolvedValue({ id: "org-1", name: "Fête de Plainpalais", slug: "fete", active: true, suspendedAt: null })
})

describe("slug rename racing another organisation (#1858)", () => {
  it("the organisation's settings answer 409", async () => {
    m.orgUpdate.mockRejectedValue(uniqueViolation)
    const { PATCH } = await import("@/app/api/admin/settings/organization/route")
    const res = await PATCH(json({ slug: "carnaval" }))
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/déjà utilisé/)
  })

  it("the super admin's edit answers 409", async () => {
    m.orgUpdate.mockRejectedValue(uniqueViolation)
    const { PATCH } = await import("@/app/api/super-admin/organizations/[id]/route")
    const res = await PATCH(json({ slug: "carnaval" }), { params: Promise.resolve({ id: "org-1" }) })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/déjà utilisé/)
  })

  it("another failure is not taken for a taken slug", async () => {
    m.orgUpdate.mockRejectedValue(new Error("connection lost"))
    const { PATCH } = await import("@/app/api/admin/settings/organization/route")
    await expect(PATCH(json({ slug: "carnaval" }))).rejects.toThrow("connection lost")
  })

  it("a unique violation without a slug change is not taken for a taken slug", async () => {
    m.orgUpdate.mockRejectedValue(uniqueViolation)
    const { PATCH } = await import("@/app/api/admin/settings/organization/route")
    await expect(PATCH(json({ publicTitle: "Fête" }))).rejects.toThrow(/Unique constraint/)
  })
})

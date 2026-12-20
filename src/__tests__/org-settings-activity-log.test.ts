// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

// Owner changes to the organisation's settings leave a trace in « Activité »: who changed what.
const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))

const m = vi.hoisted(() => ({ before: vi.fn(), update: vi.fn(), log: vi.fn(), slugDelete: vi.fn() }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => unknown) => fn({ organization: { findUnique: m.before, update: m.update }, orgSlugHistory: { deleteMany: vi.fn(), create: vi.fn() } }),
    organization: { findUnique: vi.fn().mockResolvedValue({ slug: "fete" }), findFirst: vi.fn().mockResolvedValue(null) },
    orgSlugHistory: { findFirst: vi.fn().mockResolvedValue(null) },
  },
}))
vi.mock("@/lib/org-log", () => ({ adminActor: (s: { user: { id: string } }) => ({ type: "admin", id: s.user.id }), logOrgEvent: m.log }))

const request = (method: string, url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

describe("organisation settings: activity log", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireOrgSessionMock.mockResolvedValue({ organizationId: "org-a", session: { user: { id: "owner-2" } }, db: { orgSlugHistory: { deleteMany: m.slugDelete } } })
    m.before.mockResolvedValue({ name: "Fête", slug: "fete", timeZone: "Europe/Zurich", volunteerCharter: "Ancienne charte" })
    m.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ name: "Fête", slug: "fete", timeZone: "Europe/Zurich", volunteerCharter: "Ancienne charte", ...data }))
  })

  it("records the slug, time zone and charter change with the owner who made it", async () => {
    const { PATCH } = await import("@/app/api/admin/settings/organization/route")
    const res = await PATCH(request("PATCH", "/api/admin/settings/organization", { slug: "fete-2027", timeZone: "Europe/Paris", volunteerCharter: "Nouvelle", name: "Fête" }))
    expect(res.status).toBe(200)
    expect(m.log).toHaveBeenCalledTimes(1)
    expect(m.log).toHaveBeenCalledWith({
      organizationId: "org-a",
      actor: { type: "admin", id: "owner-2" },
      action: "organization.settings_updated",
      entityType: "Organization",
      entityId: "org-a",
      changes: {
        slug: { from: "fete", to: "fete-2027" },
        timeZone: { from: "Europe/Zurich", to: "Europe/Paris" },
        volunteerCharter: { from: { length: 15 }, to: { length: 8 } },
      },
    })
  })

  it("writes nothing when the save changed nothing", async () => {
    const { PATCH } = await import("@/app/api/admin/settings/organization/route")
    expect((await PATCH(request("PATCH", "/api/admin/settings/organization", { name: "Fête" }))).status).toBe(200)
    expect(m.log).not.toHaveBeenCalled()
  })

  it("records an old address removed, and nothing when there was none", async () => {
    const { DELETE } = await import("@/app/api/admin/settings/organization/slugs/route")
    m.slugDelete.mockResolvedValueOnce({ count: 1 })
    expect((await DELETE(request("DELETE", "/api/admin/settings/organization/slugs", { slug: " ancienne " }))).status).toBe(200)
    expect(m.slugDelete).toHaveBeenCalledWith({ where: { slug: "ancienne", organizationId: "org-a" } })
    expect(m.log).toHaveBeenCalledWith(expect.objectContaining({ action: "organization.slug_alias_deleted", actor: { type: "admin", id: "owner-2" }, changes: { slug: { from: "ancienne", to: null } } }))

    m.log.mockClear()
    m.slugDelete.mockResolvedValueOnce({ count: 0 })
    await DELETE(request("DELETE", "/api/admin/settings/organization/slugs", { slug: "inconnue" }))
    expect(m.log).not.toHaveBeenCalled()
  })
})

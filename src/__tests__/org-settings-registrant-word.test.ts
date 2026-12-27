// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))

const update = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({ organization: { findUnique: async () => null, update } }) },
}))

const patch = (body: unknown) =>
  new Request("http://localhost/api/admin/settings/organization", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

// « Bénévoles ou membres » (#1919): an owner's choice between two words.
describe("PATCH /api/admin/settings/organization — registrantWord (#1919)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireOrgSessionMock.mockResolvedValue({ organizationId: "org-a", session: { user: { id: "admin-1" } } })
    update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ name: "Org", slug: "org", ...data }))
  })

  it("saves the word on the caller's organisation only", async () => {
    const { PATCH } = await import("@/app/api/admin/settings/organization/route")
    const res = await PATCH(patch({ registrantWord: "membre" }))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ registrantWord: "membre" })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "org-a" }, data: { registrantWord: "membre" } }))
  })

  it("refuses any other value without writing", async () => {
    const { PATCH } = await import("@/app/api/admin/settings/organization/route")
    for (const registrantWord of ["volontaire", "", null, true, ["membre"]]) {
      expect((await PATCH(patch({ registrantWord }))).status).toBe(400)
    }
    expect(update).not.toHaveBeenCalled()
  })

  it("is reserved to the owner", async () => {
    requireOrgSessionMock.mockResolvedValue(NextResponse.json({ error: "Réservé aux propriétaires." }, { status: 403 }))
    const { PATCH } = await import("@/app/api/admin/settings/organization/route")
    expect((await PATCH(patch({ registrantWord: "membre" }))).status).toBe(403)
    expect(requireOrgSessionMock).toHaveBeenCalledWith("owner")
    expect(update).not.toHaveBeenCalled()
  })
})

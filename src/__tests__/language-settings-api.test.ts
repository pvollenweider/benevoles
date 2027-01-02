// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextResponse } from "next/server"
import { keepPublishedLanguages } from "@/i18n/published-languages"

const m = vi.hoisted(() => ({ guard: vi.fn(), updateMany: vi.fn(), update: vi.fn(), languages: [] as string[], reload: vi.fn(), session: vi.fn() }))
vi.mock("@/auth", () => ({ unstable_update: m.session }))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: m.guard }))
vi.mock("@/lib/prisma", () => {
  const organization = { findUnique: async () => ({ languages: m.languages }), update: m.update }
  return { prisma: { organization, $transaction: (fn: (tx: unknown) => unknown) => fn({ organization }) } }
})
vi.mock("@/lib/offered-languages-data", () => ({ loadOfferedLanguages: m.reload }))

const request = (path: string, body: unknown) => new Request(`http://localhost${path}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

beforeEach(() => {
  vi.clearAllMocks()
  m.languages = []
  keepPublishedLanguages([])
  m.updateMany.mockResolvedValue({ count: 1 })
  m.reload.mockResolvedValue(undefined)
  m.session.mockResolvedValue(null)
  m.update.mockImplementation(async ({ data }: { data: object }) => ({ name: "Org", slug: "org", ...data }))
  m.guard.mockResolvedValue({ db: { adminUser: { updateMany: m.updateMany } }, organizationId: "org-a", session: { user: { id: "adm-1" } } })
})

describe("PATCH /api/admin/account/language (#1981)", () => {
  const patch = async (body: unknown) => (await import("@/app/api/admin/account/language/route")).PATCH(request("/api/admin/account/language", body))

  it.each(["en", "fr", null])("keeps %j in the signed-in account", async (language) => {
    expect((await patch({ language })).status).toBe(200)
    expect(m.updateMany).toHaveBeenCalledWith({ where: { id: "adm-1", organizationId: "org-a" }, data: { language } })
    expect(m.session).toHaveBeenCalledExactlyOnceWith({})
  })
  it("is saved even when this session could not take it", async () => {
    m.session.mockRejectedValue(new Error("no cookie"))
    expect((await patch({ language: "en" })).status).toBe(200)
  })
  it("refuses anything else without writing", async () => {
    for (const body of [{ language: "de" }, { language: "fr-x-pseudo" }, { language: ["en"] }, {}, null]) expect((await patch(body)).status).toBe(400)
    expect(m.updateMany).not.toHaveBeenCalled()
    expect(m.session).not.toHaveBeenCalled()
  })
  it("has nothing to change for a super admin looking at an organisation", async () => {
    m.updateMany.mockResolvedValue({ count: 0 })
    expect((await patch({ language: "en" })).status).toBe(404)
  })
})

describe("PATCH /api/admin/settings/organization, default language (#1981)", () => {
  const patch = async (body: object) => (await import("@/app/api/admin/settings/organization/route")).PATCH(request("/api/admin/settings/organization", body))

  it("keeps a published language, French as nothing, and the pages know it at once", async () => {
    keepPublishedLanguages(["en"])
    expect((await patch({ defaultLanguage: "en" })).status).toBe(200)
    expect(m.update).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: "org-a" }, data: { defaultLanguage: "en" } }))
    expect((await patch({ defaultLanguage: "fr" })).status).toBe(200)
    expect(m.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { defaultLanguage: null } }))
    expect(m.reload).toHaveBeenCalledTimes(2)
  })
  it("refuses a language that is not published, except where the beta gave it", async () => {
    expect((await patch({ defaultLanguage: "en" })).status).toBe(400)
    expect(m.update).not.toHaveBeenCalled()
    m.languages = ["en"]
    expect((await patch({ defaultLanguage: "en" })).status).toBe(200)
  })
  it("refuses anything else, and no longer writes the list of the beta", async () => {
    keepPublishedLanguages(["en"])
    for (const defaultLanguage of ["de", "fr-x-pseudo", ["en"], null, 1]) expect((await patch({ defaultLanguage })).status, JSON.stringify(defaultLanguage)).toBe(400)
    await patch({ languages: ["en"] })
    expect(m.update).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ languages: ["en"] }) }))
  })
  it("is reserved to the owner", async () => {
    m.guard.mockResolvedValue(NextResponse.json({ error: "Réservé." }, { status: 403 }))
    expect((await patch({ defaultLanguage: "en" })).status).toBe(403)
    expect(m.guard).toHaveBeenCalledWith("owner")
  })
})

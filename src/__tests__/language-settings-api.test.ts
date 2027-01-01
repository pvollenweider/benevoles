// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ guard: vi.fn(), updateMany: vi.fn(), update: vi.fn(), languages: [] as string[], adopt: vi.fn(), reload: vi.fn(), session: vi.fn() }))
vi.mock("@/auth", () => ({ unstable_update: m.session }))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: m.guard }))
vi.mock("@/lib/prisma", () => {
  const organization = { findUnique: async () => ({ languages: m.languages }), update: m.update }
  return { prisma: { organization, $transaction: (fn: (tx: unknown) => unknown) => fn({ organization }) } }
})
vi.mock("@/lib/beta-access", async (original) => ({ ...(await original<object>()), canAdoptBeta: m.adopt }))
vi.mock("@/lib/offered-languages-data", () => ({ loadOfferedLanguages: m.reload }))

const request = (path: string, body: unknown) => new Request(`http://localhost${path}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

beforeEach(() => {
  vi.clearAllMocks()
  m.languages = []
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

describe("PATCH /api/admin/settings/organization, languages (#1981, beta)", () => {
  const patch = async (languages: unknown) => (await import("@/app/api/admin/settings/organization/route")).PATCH(request("/api/admin/settings/organization", { languages }))

  it("adds English where the beta is open to the association, and the pages know it at once", async () => {
    m.adopt.mockResolvedValue(true)
    expect((await patch(["en"])).status).toBe(200)
    expect(m.adopt).toHaveBeenCalledWith("org-a", "languages")
    expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "org-a" }, data: { languages: ["en"] } }))
    expect(m.reload).toHaveBeenCalledOnce()
  })
  it("refuses it where the beta is not open", async () => {
    m.adopt.mockResolvedValue(false)
    expect((await patch(["en"])).status).toBe(403)
    expect(m.update).not.toHaveBeenCalled()
  })
  it("lets an association keep or stop what it already offers, beta open or not", async () => {
    m.adopt.mockResolvedValue(false)
    m.languages = ["en"]
    expect((await patch(["en"])).status).toBe(200)
    expect((await patch([])).status).toBe(200)
    expect(m.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { languages: [], defaultLanguage: null } }))
  })
  it("keeps a default among the languages offered after the save, French as nothing", async () => {
    m.adopt.mockResolvedValue(true)
    const save = async (body: object) => (await (await import("@/app/api/admin/settings/organization/route")).PATCH(request("/api/admin/settings/organization", body))).status
    expect(await save({ defaultLanguage: "en" })).toBe(400)
    expect(await save({ languages: [], defaultLanguage: "en" })).toBe(400)
    expect(await save({ languages: ["en"], defaultLanguage: ["en"] })).toBe(400)
    expect(m.update).not.toHaveBeenCalled()
    expect(await save({ languages: ["en"], defaultLanguage: "en" })).toBe(200)
    expect(m.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { languages: ["en"], defaultLanguage: "en" } }))
    m.languages = ["en"]
    expect(await save({ defaultLanguage: "fr" })).toBe(200)
    expect(m.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { defaultLanguage: null } }))
    expect(m.reload).toHaveBeenCalledTimes(2)
  })
  it("refuses what is not a list of languages it knows", async () => {
    m.adopt.mockResolvedValue(true)
    for (const languages of ["en", null, { en: true }, ["de"], ["fr-x-pseudo"]]) expect((await patch(languages)).status, JSON.stringify(languages)).toBe(400)
    expect(m.update).not.toHaveBeenCalled()
  })
  it("is reserved to the owner", async () => {
    m.guard.mockResolvedValue(NextResponse.json({ error: "Réservé." }, { status: 403 }))
    expect((await patch(["en"])).status).toBe(403)
    expect(m.guard).toHaveBeenCalledWith("owner")
  })
})

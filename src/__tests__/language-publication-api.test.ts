import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"
import { englishSiteOpen, keepPublishedLanguages } from "@/i18n/published-languages"

// The public site in English (#1981): opened by the super admin only, at once, logged with it.
const m = vi.hoisted(() => ({ guard: vi.fn(), stored: null as unknown, upsert: vi.fn(), log: vi.fn() }))
vi.mock("@/lib/auth-guard", () => ({ requireSuperAdmin: m.guard }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    platformSetting: { findMany: vi.fn(async () => (m.stored ? [{ key: "site.english", value: m.stored }] : [])) },
    $transaction: async (fn: (t: unknown) => unknown) => fn({ platformSetting: { upsert: m.upsert }, operatorLog: { create: m.log } }),
  },
}))
const { PUT } = await import("@/app/api/super-admin/english-site/route")
const { readPublishedLanguages } = await import("@/lib/language-publication")
const readEnglishSite = async () => (await readPublishedLanguages()).includes("en")
const put = (body: unknown) => new Request("http://localhost/api/super-admin/english-site", { method: "PUT", body: JSON.stringify(body) })

beforeEach(() => {
  vi.clearAllMocks()
  m.stored = null
  keepPublishedLanguages([])
  m.guard.mockResolvedValue({ db: {}, session: { user: { id: "sa-1", role: "super_admin", name: "Opérateur" } } })
  m.upsert.mockImplementation(async ({ create }) => { m.stored = create.value })
})

describe("the switch that publishes English", () => {
  it("is for the super admin only", async () => {
    m.guard.mockResolvedValueOnce(NextResponse.json({ error: "Non autorisé" }, { status: 403 }))
    expect((await PUT(put({ open: true }))).status).toBe(403)
    expect(m.upsert).not.toHaveBeenCalled()
    expect(englishSiteOpen()).toBe(false)
  })
  it("refuses anything but a yes or a no", async () => {
    expect((await PUT(put({ open: "yes" }))).status).toBe(400)
    // French is always there, and only a language of the application can be published.
    for (const language of ["fr", "xx", "fr-x-pseudo", 3]) expect((await PUT(put({ open: true, language }))).status).toBe(400)
    expect(m.upsert).not.toHaveBeenCalled()
  })
  it("is closed until opened, then opens and closes at once, each time logged", async () => {
    expect(await readEnglishSite()).toBe(false)
    expect(await (await PUT(put({ open: true }))).json()).toEqual({ open: true })
    expect([englishSiteOpen(), await readEnglishSite()]).toEqual([true, true])
    expect(m.log).toHaveBeenLastCalledWith({ data: expect.objectContaining({ action: "english_site.opened", actorId: "sa-1" }) })
    await PUT(put({ language: "en", open: false }))
    expect([englishSiteOpen(), await readEnglishSite()]).toEqual([false, false])
    expect(m.log).toHaveBeenLastCalledWith({ data: expect.objectContaining({ action: "english_site.closed" }) })
  })
  it("stays closed on a value it does not know", async () => {
    m.stored = { open: "true" }
    expect(await readEnglishSite()).toBe(false)
  })
})

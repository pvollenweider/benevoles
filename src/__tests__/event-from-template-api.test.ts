import { describe, it, expect, vi, beforeEach } from "vitest"

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))

const create = vi.hoisted(() => vi.fn())
const findFirst = vi.hoisted(() => vi.fn())

const post = (body: unknown) =>
  new Request("http://localhost/api/admin/events/from-template", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

// Event templates (#395): a draft with the template's shifts, through the org-scoped client.
describe("POST /api/admin/events/from-template", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    create.mockResolvedValue({ id: "evt-new" })
    findFirst.mockResolvedValue(null)
    // One transaction builds the event (#1848): its callback runs on this same mock.
    const db = { organization: { findUnique: vi.fn().mockResolvedValue({ shiftRosterDefault: true }) }, event: { create, findFirst }, $transaction: (fn: (tx: unknown) => unknown) => fn(db) }
    requireOrgSessionMock.mockResolvedValue({ db, organizationId: "org-a", session: {} })
  })

  it("creates the draft and its shifts in one nested create", async () => {
    const { POST } = await import("@/app/api/admin/events/from-template/route")
    const res = await POST(post({ templateId: "buvette", title: "Buvette du 1er août", startDate: "2026-08-01" }))
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ id: "evt-new", shiftCount: 10 })
    const data = create.mock.calls[0][0].data
    expect(data).toMatchObject({ title: "Buvette du 1er août", slug: "buvette-du-1er-aout", organizationId: "org-a", publicStatus: "draft" })
    expect(data.startDate.toISOString()).toBe("2026-08-01T00:00:00.000Z")
    expect(data.endDate.toISOString()).toBe("2026-08-01T00:00:00.000Z")
    expect(data.shifts.create).toHaveLength(10)
    expect(data.shifts.create[1]).toMatchObject({ roleName: "Bar", label: "Bar", startTime: "10:00", endTime: "13:00", capacity: 3, status: "open", displayOrder: 100 })
    expect(data.shifts.create[1].date.toISOString()).toBe("2026-08-01T00:00:00.000Z")
  })

  it("creates the event inside one transaction (#1848)", async () => {
    const tx = vi.fn((fn: (t: unknown) => unknown, options?: unknown) => (void options, fn(db)))
    const db = { organization: { findUnique: vi.fn().mockResolvedValue({ shiftRosterDefault: true }) }, event: { create, findFirst }, $transaction: tx }
    requireOrgSessionMock.mockResolvedValue({ db, organizationId: "org-a", session: {} })
    const { POST } = await import("@/app/api/admin/events/from-template/route")
    expect((await POST(post({ templateId: "buvette", title: "Buvette", startDate: "2026-08-01" }))).status).toBe(201)
    expect(tx).toHaveBeenCalledOnce()
    expect(tx.mock.calls[0][1]).toEqual({ timeout: 30_000, maxWait: 10_000 })
  })

  it("suffixes the slug when it's taken and defaults the title to the template's", async () => {
    findFirst.mockResolvedValue({ id: "evt-old" })
    const { POST } = await import("@/app/api/admin/events/from-template/route")
    const res = await POST(post({ templateId: "sport", startDate: "2026-09-12" }))
    expect(res.status).toBe(201)
    const data = create.mock.calls[0][0].data
    expect(data.title).toBe("Course populaire")
    expect(data.slug).toMatch(/^course-populaire-\d+$/)
  })

  it("stores the window proposed for a regular activity (#1918), none otherwise, and refuses an invalid one", async () => {
    const { POST } = await import("@/app/api/admin/events/from-template/route")
    expect((await POST(post({ templateId: "buvette", startDate: "2026-08-01", openWeeksAhead: 6 }))).status).toBe(201)
    expect(create.mock.calls[0][0].data.openWeeksAhead).toBe(6)
    expect((await POST(post({ templateId: "buvette", startDate: "2026-08-01" }))).status).toBe(201)
    expect(create.mock.calls[1][0].data.openWeeksAhead).toBeNull()
    expect((await POST(post({ templateId: "buvette", startDate: "2026-08-01", openWeeksAhead: 53 }))).status).toBe(400)
    expect(create).toHaveBeenCalledTimes(2)
  })

  it("refuses an unknown template or a bad date without creating anything", async () => {
    const { POST } = await import("@/app/api/admin/events/from-template/route")
    expect((await POST(post({ templateId: "gala", startDate: "2026-09-12" }))).status).toBe(400)
    expect((await POST(post({ templateId: "buvette", startDate: "12/09/2026" }))).status).toBe(400)
    expect((await POST(post({}))).status).toBe(400)
    expect(create).not.toHaveBeenCalled()
  })
})

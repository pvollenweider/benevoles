import { describe, it, expect, vi, beforeEach } from "vitest"
// Routes reach tenant models through the org-scoped `db` (#268): expose the same model mocks there.
import { prisma as prismaMock } from "@/lib/prisma"

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))

const updateMany = vi.hoisted(() => vi.fn())
const findMany = vi.hoisted(() => vi.fn())
const $transaction = vi.hoisted(() => vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)))
vi.mock("@/lib/prisma", () => ({ prisma: { eventPage: { updateMany, findMany }, $transaction } }))

function post(body: unknown) {
  return new Request("http://localhost/api/admin/events/evt-1/pages/reorder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("POST /api/admin/events/[id]/pages/reorder", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireOrgSessionMock.mockResolvedValue({
      db: { ...prismaMock, event: { findFirst: vi.fn().mockResolvedValue({ id: "evt-1" }) } },
      organizationId: "org-a",
      session: { user: { id: "admin-1" } },
    })
    updateMany.mockResolvedValue({ count: 1 })
    findMany.mockResolvedValue([{ id: "p1" }, { id: "p2" }, { id: "p3" }])
  })

  it("rejects a non-array body", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/pages/reorder/route")
    const res = await POST(post({ pageIds: "not-an-array" }), { params: Promise.resolve({ id: "evt-1" }) })
    expect(res.status).toBe(400)
    expect(updateMany).not.toHaveBeenCalled()
  })

  it("sets displayOrder to the array index, scoped to the event", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/pages/reorder/route")
    const res = await POST(post({ pageIds: ["p2", "p1", "p3"] }), { params: Promise.resolve({ id: "evt-1" }) })
    expect(res.status).toBe(200)
    expect(updateMany).toHaveBeenCalledWith({ where: { id: "p2", eventId: "evt-1" }, data: { displayOrder: 0 } })
    expect(updateMany).toHaveBeenCalledWith({ where: { id: "p1", eventId: "evt-1" }, data: { displayOrder: 1 } })
    expect(updateMany).toHaveBeenCalledWith({ where: { id: "p3", eventId: "evt-1" }, data: { displayOrder: 2 } })
  })

  it("writes the whole order in one transaction (#1858)", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/pages/reorder/route")
    await POST(post({ pageIds: ["p3", "p2", "p1"] }), { params: Promise.resolve({ id: "evt-1" }) })
    expect($transaction).toHaveBeenCalledOnce()
    expect(($transaction.mock.calls[0] as unknown[])[0]).toHaveLength(3)
  })

  it("answers 409 and writes nothing when a page was added or deleted meanwhile (#1858)", async () => {
    const { POST } = await import("@/app/api/admin/events/[id]/pages/reorder/route")
    const missing = await POST(post({ pageIds: ["p2", "p1"] }), { params: Promise.resolve({ id: "evt-1" }) })
    expect(missing.status).toBe(409)
    const unknown = await POST(post({ pageIds: ["p2", "p1", "p3", "p9"] }), { params: Promise.resolve({ id: "evt-1" }) })
    expect(unknown.status).toBe(409)
    expect(updateMany).not.toHaveBeenCalled()
    expect($transaction).not.toHaveBeenCalled()
  })
})

import { describe, it, expect, vi, beforeEach } from "vitest"
import { COLETTE, ELODIE, SAMI, adminsMatching, teamOf } from "@/__tests__/helpers/front-desk-accounts"

vi.mock("@/lib/env", () => ({ env: { AUTH_SECRET: "test-secret-at-least-32-characters-long" } }))

const requireSuperAdminMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireSuperAdmin: requireSuperAdminMock }))

const adminUserFindMany = vi.hoisted(() => vi.fn())
const sendCreate = vi.hoisted(() => vi.fn())
const sendUpdate = vi.hoisted(() => vi.fn())
const sendFindFirst = vi.hoisted(() => vi.fn())
const executeRaw = vi.hoisted(() => vi.fn())
const sendNotificationMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/notifications", () => ({ sendNotification: sendNotificationMock }))

function setupGuard(recipients: { id: string; email: string; name: string }[]) {
  requireSuperAdminMock.mockResolvedValue({
    session: { user: { id: "super-1" } },
    db: dbOf(recipients),
  })
}

/** The claim (#1894) runs in a transaction: the row first, its success count once the sends are done. */
function dbOf(recipients: { id: string; email: string; name: string }[]) {
  sendCreate.mockResolvedValue({ id: "send-1" })
  sendUpdate.mockImplementation(async ({ data }: { data: { successCount: number } }) => ({ id: "send-1", ...sendCreate.mock.calls.at(-1)?.[0].data, ...data }))
  const productUpdateSend = { create: sendCreate, update: sendUpdate, findFirst: sendFindFirst }
  return {
    adminUser: { findMany: adminUserFindMany.mockResolvedValue(recipients) },
    productUpdateSend,
    $transaction: async (fn: (tx: unknown) => unknown) => fn({ $executeRaw: executeRaw, productUpdateSend }),
  }
}

function post(body: unknown) {
  return new Request("http://localhost/api/super-admin/product-updates/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("POST /api/super-admin/product-updates/send", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sendNotificationMock.mockResolvedValue({ ok: true })
    sendFindFirst.mockResolvedValue(null)
  })

  it("rejects a missing subject or content", async () => {
    setupGuard([])
    const { POST } = await import("@/app/api/super-admin/product-updates/send/route")
    const res = await POST(post({ subject: "", content: "" }))
    expect(res.status).toBe(400)
    expect(sendCreate).not.toHaveBeenCalled()
  })

  it("sends only to active, opted-in admins and records the send", async () => {
    setupGuard([
      { id: "adm-1", email: "a@x.com", name: "Alice" },
      { id: "adm-2", email: "b@x.com", name: "Bob" },
    ])

    const { POST } = await import("@/app/api/super-admin/product-updates/send/route")
    const res = await POST(post({ subject: "Hello", content: "Body" }))
    expect(res.status).toBe(201)

    expect(adminUserFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true, receiveProductUpdates: true, role: { in: ["admin", "organizer", "super_admin"] } } }),
    )
    expect(sendNotificationMock).toHaveBeenCalledTimes(2)
    expect(sendNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "product_update",
        recipient: { email: "a@x.com", name: "Alice" },
        data: expect.objectContaining({ subject: "Hello", content: "Body" }),
      }),
    )
    expect(sendCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ subject: "Hello", content: "Body", recipientCount: 2, successCount: 0, sentByAdminId: "super-1" }) }),
    )
    expect(sendUpdate).toHaveBeenCalledWith({ where: { id: "send-1" }, data: { successCount: 2 } })
    expect(await res.json()).toMatchObject({ id: "send-1", recipientCount: 2, successCount: 2 })
  })

  it("includes a per-admin unsubscribe link unique to each recipient", async () => {
    setupGuard([{ id: "adm-1", email: "a@x.com", name: "Alice" }])

    const { POST } = await import("@/app/api/super-admin/product-updates/send/route")
    await POST(post({ subject: "Hi", content: "Body" }))

    const data = sendNotificationMock.mock.calls[0][0].data
    expect(data.unsubscribeUrl).toContain("admin=adm-1")
    expect(data.unsubscribeUrl).toContain("token=")
  })

  it("counts a failed send without failing the whole request", async () => {
    setupGuard([
      { id: "adm-1", email: "a@x.com", name: "Alice" },
      { id: "adm-2", email: "b@x.com", name: "Bob" },
    ])
    sendNotificationMock
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, reason: "smtp down" })

    const { POST } = await import("@/app/api/super-admin/product-updates/send/route")
    const res = await POST(post({ subject: "Hi", content: "Body" }))
    expect(res.status).toBe(201)
    expect(sendUpdate).toHaveBeenCalledWith({ where: { id: "send-1" }, data: { successCount: 1 } })
  })
})

describe("POST /api/super-admin/product-updates/send, sent once (#1894)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sendNotificationMock.mockResolvedValue({ ok: true })
    sendFindFirst.mockResolvedValue(null)
  })

  it("claims the send under a lock before any email, and refuses the same one sent within 10 minutes", async () => {
    setupGuard([{ id: "adm-1", email: "lea.favre@example.org", name: "Léa Favre" }])
    const { POST } = await import("@/app/api/super-admin/product-updates/send/route")
    expect((await POST(post({ subject: "Nouveautés", content: "Texte" }))).status).toBe(201)
    expect(executeRaw).toHaveBeenCalledOnce()
    expect(sendFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ subject: "Nouveautés", content: "Texte", createdAt: { gte: expect.any(Date) } }),
    }))
    const since = (sendFindFirst.mock.calls[0][0] as { where: { createdAt: { gte: Date } } }).where.createdAt.gte
    expect(Date.now() - since.getTime()).toBeGreaterThanOrEqual(10 * 60_000 - 1000)
    expect(sendCreate.mock.invocationCallOrder[0]).toBeLessThan(sendNotificationMock.mock.invocationCallOrder[0])

    // The double click: the first send's row is found.
    vi.clearAllMocks()
    sendFindFirst.mockResolvedValue({ id: "send-1" })
    const again = await POST(post({ subject: "Nouveautés", content: "Texte" }))
    expect(again.status).toBe(409)
    expect((await again.json()).error).toMatch(/il y a moins de 10 minutes/)
    expect(sendNotificationMock).not.toHaveBeenCalled()
    expect(sendCreate).not.toHaveBeenCalled()
  })

  it("sends five at a time, never every recipient at once", async () => {
    const recipients = Array.from({ length: 12 }, (_, i) => ({ id: `adm-${i}`, email: `admin${i}@example.org`, name: `Admin ${i}` }))
    setupGuard(recipients)
    let inFlight = 0
    let peak = 0
    sendNotificationMock.mockImplementation(async () => {
      inFlight++
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 1))
      inFlight--
      return { ok: true }
    })
    const { POST } = await import("@/app/api/super-admin/product-updates/send/route")
    expect((await POST(post({ subject: "Nouveautés", content: "Texte" }))).status).toBe(201)
    expect(sendNotificationMock).toHaveBeenCalledTimes(12)
    expect(peak).toBe(5)
    expect(sendUpdate).toHaveBeenCalledWith({ where: { id: "send-1" }, data: { successCount: 12 } })
  })
})

// Front desk (#1142): opted in by the column's default like any account, but never written to.
describe("POST /api/super-admin/product-updates/send and a front-desk account", () => {
  it("sends to the owner and the organiser, never to a front-desk account", async () => {
    vi.clearAllMocks()
    sendNotificationMock.mockResolvedValue({ ok: true })
    sendFindFirst.mockResolvedValue(null)
    setupGuard([])
    adminUserFindMany.mockImplementation(async ({ where }: { where: unknown }) => adminsMatching(where, teamOf("org-fete")))
    const { POST } = await import("@/app/api/super-admin/product-updates/send/route")
    expect((await POST(post({ subject: "Hello", content: "Body" }))).status).toBe(201)
    const recipients = sendNotificationMock.mock.calls.map(([payload]) => payload.recipient.email)
    expect(recipients.sort()).toEqual([ELODIE.email, SAMI.email].sort())
    expect(recipients).not.toContain(COLETTE.email)
  })
})

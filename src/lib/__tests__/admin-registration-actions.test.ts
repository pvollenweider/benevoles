import { describe, it, expect, vi, beforeEach } from "vitest"
// Swap requests (#1174) end through their own module, tested on Postgres (src/__integration__/shift-swaps.int.test.ts).
vi.mock("@/lib/shift-swap-server", () => ({ endSwapsIn: vi.fn(), endSwapsAfter: vi.fn() }))

const m = vi.hoisted(() => ({
  logEvent: vi.fn(),
  sendNotification: vi.fn(),
  promoteNextInWaitlist: vi.fn(),
  tagVolunteerAsResponsable: vi.fn(),
}))
vi.mock("../event-log", () => ({ logEvent: m.logEvent }))
vi.mock("../notifications", () => ({ sendNotification: m.sendNotification }))
vi.mock("../notifications/outbox", () => ({
  // Stored with the transaction (#352); what matters is the payload queued.
  enqueueNotifications: async (payloads: unknown[]) => { payloads.forEach((p) => m.sendNotification(p)); return payloads.map((_, i) => `row-${i}`) },
  deliverAfterResponse: () => {},
  collectNotifications: () => {
    const payloads: unknown[] = []
    return { payloads, send: async (p: unknown) => { payloads.push(p); return { ok: true } } }
  },
}))
vi.mock("../waitlist", () => ({ promoteNextInWaitlist: m.promoteNextInWaitlist }))
vi.mock("../sector-leaders", () => ({ tagVolunteerAsResponsable: m.tagVolunteerAsResponsable }))
vi.mock("../report-error", () => ({ reportError: () => () => {} }))

import { cancelRegistrations, resendManagementLinks, addSectorLeader } from "../admin-registration-actions"
import type { OrgScopedPrisma } from "../prisma-org"

const actor = { type: "admin" as const, id: "admin-1" }

beforeEach(() => {
  for (const fn of Object.values(m)) fn.mockReset()
  m.logEvent.mockResolvedValue("log-1")
  m.promoteNextInWaitlist.mockResolvedValue(undefined)
  m.tagVolunteerAsResponsable.mockResolvedValue(undefined)
  m.sendNotification.mockResolvedValue({ ok: true })
})

describe("cancelRegistrations", () => {
  it("skips rows no longer live, reopens a full shift, one promotion per freed spot, in sequence", async () => {
    const updateMany = vi.fn()
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 }) // cancelled meanwhile
      .mockResolvedValueOnce({ count: 1 })
    const shiftUpdateMany = vi.fn()
    const db = {
      registration: { updateMany, count: vi.fn().mockResolvedValue(3), findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn() },
      shift: { findFirst: vi.fn().mockResolvedValue({ capacity: 5, status: "full" }), updateMany: shiftUpdateMany },
      async $transaction(fn: (tx: unknown) => unknown) { return fn(this) },
    } as unknown as OrgScopedPrisma
    const t = (id: string) => ({ id, eventId: "e1", shiftId: "s1", status: "active" })

    const ids = await cancelRegistrations(db, actor, [t("r1"), t("r2"), t("r3")])

    expect(ids).toEqual(["r1", "r3"])
    // Only a place, or one awaiting its email confirmation, is removed (#1800).
    expect(updateMany).toHaveBeenCalledWith({ where: { id: "r1", status: { in: ["active", "unconfirmed"] } }, data: { status: "cancelled" } })
    expect(m.logEvent).toHaveBeenCalledTimes(2)
    expect(shiftUpdateMany).toHaveBeenCalledWith({ where: { id: "s1" }, data: { status: "open" } })
    expect(m.promoteNextInWaitlist).toHaveBeenCalledTimes(2)
  })

  it("keeps a shift full while places are still held, counting offered, requested and unconfirmed (#1800)", async () => {
    const count = vi.fn().mockResolvedValue(5)
    const shiftUpdateMany = vi.fn()
    const db = {
      registration: { updateMany: vi.fn().mockResolvedValue({ count: 1 }), count, findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn() },
      shift: { findFirst: vi.fn().mockResolvedValue({ capacity: 5, status: "full" }), updateMany: shiftUpdateMany },
      async $transaction(fn: (tx: unknown) => unknown) { return fn(this) },
    } as unknown as OrgScopedPrisma
    await cancelRegistrations(db, actor, [{ id: "r1", eventId: "e1", shiftId: "s1", status: "active" }])
    expect(count).toHaveBeenCalledWith({ where: { shiftId: "s1", status: { in: ["active", "offered", "requested", "unconfirmed"] } } })
    expect(shiftUpdateMany).not.toHaveBeenCalled()
  })
})

describe("resendManagementLinks", () => {
  it("sends one email per volunteer and skips volunteers without email", async () => {
    const ev = { title: "F", organization: { slug: "a" } }
    const v = (id: string, email: string | null) => ({ id, firstName: "A", lastName: "B", email })
    const res = await resendManagementLinks([
      { editToken: "t1", volunteer: v("v1", "a@x.com"), event: ev },
      { editToken: "t2", volunteer: v("v1", "a@x.com"), event: ev },
      { editToken: "t3", volunteer: v("v2", null), event: ev },
    ])
    expect(m.sendNotification).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ sent: 1, failed: 0, skipped: 1 })
  })

  it("counts failures", async () => {
    m.sendNotification.mockResolvedValue({ ok: false })
    const res = await resendManagementLinks([
      { editToken: "t1", volunteer: { id: "v1", firstName: "A", lastName: "B", email: "a@x.com" }, event: { title: "F", organization: { slug: "a" } } },
    ])
    expect(res).toEqual({ sent: 0, failed: 1, skipped: 0 })
  })
})

describe("addSectorLeader", () => {
  const ctx = { organizationId: "org-a", actor, event: { id: "e1", title: "F", organization: { slug: "a" } } }

  it("reports an existing leader without creating or emailing", async () => {
    const create = vi.fn()
    const db = { sectorLeader: { findFirst: vi.fn().mockResolvedValue({ id: "l1" }), create } } as unknown as OrgScopedPrisma
    expect((await addSectorLeader(db, ctx, { roleName: "Bar", name: "A", email: "a@x.com" })).status).toBe("exists")
    expect(create).not.toHaveBeenCalled()
    expect(m.sendNotification).not.toHaveBeenCalled()
  })

  it("creates, logs, tags and emails a new leader", async () => {
    const leader = { id: "l2", roleName: "Bar", name: "A", email: "a@x.com", token: "tok" }
    const db = { sectorLeader: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue(leader) }, shift: { findFirst: vi.fn().mockResolvedValue({ id: "shift-1" }) }, async $transaction(fn: (tx: unknown) => unknown) { return fn(this) }, } as unknown as OrgScopedPrisma
    expect((await addSectorLeader(db, ctx, { roleName: "Bar", name: "A", email: "a@x.com" })).status).toBe("created")
    expect(m.logEvent).toHaveBeenCalledWith(expect.objectContaining({ action: "sectorleader.added" }))
    expect(m.tagVolunteerAsResponsable).toHaveBeenCalledWith("org-a", "a@x.com")
    expect(m.sendNotification).toHaveBeenCalledWith(expect.objectContaining({ kind: "sector_leader_invite" }))
  })

  it("refuses a poste the event does not have, and creates nothing (#1803)", async () => {
    const create = vi.fn()
    const shiftFindFirst = vi.fn().mockResolvedValue(null)
    const db = { sectorLeader: { findFirst: vi.fn().mockResolvedValue(null), create }, shift: { findFirst: shiftFindFirst }, async $transaction(fn: (tx: unknown) => unknown) { return fn(this) } } as unknown as OrgScopedPrisma
    const res = await addSectorLeader(db, ctx, { roleName: "Barr", name: "A", email: "a@x.com" })
    expect(res).toMatchObject({ status: "refused", httpStatus: 404 })
    expect(shiftFindFirst.mock.calls[0][0].where).toMatchObject({ roleName: "Barr", status: { not: "cancelled" } })
    expect(create).not.toHaveBeenCalled()
    expect(m.sendNotification).not.toHaveBeenCalled()
  })

  it("answers « exists » when a parallel request created the same leader first (#1803)", async () => {
    const existing = { id: "l1" }
    const findFirst = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(existing)
    const create = vi.fn().mockRejectedValue(Object.assign(new Error("Unique constraint failed"), { code: "P2002" }))
    const db = { sectorLeader: { findFirst, create }, shift: { findFirst: vi.fn().mockResolvedValue({ id: "s1" }) }, async $transaction(fn: (tx: unknown) => unknown) { return fn(this) } } as unknown as OrgScopedPrisma
    expect(await addSectorLeader(db, ctx, { roleName: "Bar", name: "A", email: "a@x.com" })).toEqual({ status: "exists", leader: existing })
  })
})

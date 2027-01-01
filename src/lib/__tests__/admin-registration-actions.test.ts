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
import { LIVE_STATUSES } from "../registration-capacity"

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

describe("cancelRegistrations, lock order (#1852)", () => {
  const t = (id: string) => ({ id, eventId: "e1", shiftId: "s1", status: "active" })
  const makeDb = (updateMany: ReturnType<typeof vi.fn>, transaction?: ReturnType<typeof vi.fn>) => {
    const db: Record<string, unknown> = {
      registration: { updateMany, count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn() },
      shift: { findFirst: vi.fn().mockResolvedValue({ capacity: 5, status: "open" }), updateMany: vi.fn() },
    }
    db.$transaction = transaction ?? vi.fn(async (fn: (tx: unknown) => unknown): Promise<unknown> => fn(db))
    return db
  }

  it("writes the registrations in id order, whatever order they were selected in", async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 })
    await cancelRegistrations(makeDb(updateMany) as unknown as OrgScopedPrisma, actor, [t("r3"), t("r1"), t("r2")])
    expect(updateMany.mock.calls.map((c) => c[0].where.id)).toEqual(["r1", "r2", "r3"])
  })

  it("runs the transaction again when it was the victim of a deadlock", async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 })
    const deadlock = { code: "P2034" }
    const transaction = vi.fn()
    const db = makeDb(updateMany, transaction)
    transaction.mockRejectedValueOnce(deadlock).mockImplementation(async (fn: (tx: unknown) => unknown) => fn(db))
    expect(await cancelRegistrations(db as unknown as OrgScopedPrisma, actor, [t("r1")])).toEqual(["r1"])
    expect(transaction).toHaveBeenCalledTimes(2)
    expect(m.logEvent).toHaveBeenCalledTimes(1)
  })
})

describe("resendManagementLinks (#1844)", () => {
  const ev = { id: "e1", title: "F", organization: { slug: "a" } }
  const v = (id: string, email: string | null) => ({ id, firstName: "A", lastName: "B", email })
  const dbWith = () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 })
    const $transaction = vi.fn(async (fn: (tx: unknown) => unknown) => fn({ registration: { updateMany } }))
    return { db: { $transaction } as unknown as OrgScopedPrisma, updateMany, $transaction }
  }

  it("queues one email per volunteer through the outbox, skips volunteers without email, stamps the link date", async () => {
    const { db, updateMany, $transaction } = dbWith()
    const now = new Date("2026-12-19T10:04:00Z")
    const res = await resendManagementLinks(db, [
      { editToken: "t1", volunteer: v("v1", "a@x.com"), event: ev, organizationId: "org-a" },
      { editToken: "t2", volunteer: v("v1", "a@x.com"), event: ev, organizationId: "org-a" },
      { editToken: "t3", volunteer: v("v2", null), event: ev, organizationId: "org-a" },
      { editToken: "t4", volunteer: v("v3", " "), event: ev, organizationId: "org-a" },
      { editToken: "t5", volunteer: v("v4", "d@x.com"), event: ev, organizationId: "org-a" },
    ], now)
    expect(res).toEqual({ sent: 2, failed: 0, skipped: 2 })
    // Queued and stamped in one transaction, the stamp in one statement for the event.
    expect($transaction).toHaveBeenCalledTimes(1)
    expect(m.sendNotification).toHaveBeenCalledTimes(2)
    expect(m.sendNotification.mock.calls[0][0]).toMatchObject({
      kind: "registration_link_resend",
      volunteerId: "v1",
      organizationId: "org-a",
      recipient: { email: "a@x.com" },
      data: { editToken: "t1" },
      dedupeKey: `registration_link_resend:admin:e1:v1:${Math.floor(now.getTime() / 600_000)}`,
    })
    expect(updateMany).toHaveBeenCalledTimes(1)
    expect(updateMany).toHaveBeenCalledWith({ where: { eventId: "e1", volunteerId: { in: ["v1", "v4"] }, status: { in: [...LIVE_STATUSES] } }, data: { linkEmailedAt: now } })
  })

  it("a second click in the same ten minutes uses the same dedupe key; a later one a new key", async () => {
    const { db } = dbWith()
    const t = [{ editToken: "t1", volunteer: v("v1", "a@x.com"), event: ev, organizationId: "org-a" }]
    await resendManagementLinks(db, t, new Date("2026-12-19T10:01:00Z"))
    await resendManagementLinks(db, t, new Date("2026-12-19T10:09:00Z"))
    await resendManagementLinks(db, t, new Date("2026-12-19T10:11:00Z"))
    const keys = m.sendNotification.mock.calls.map((c) => (c[0] as { dedupeKey: string }).dedupeKey)
    expect(keys[0]).toBe(keys[1])
    expect(keys[2]).not.toBe(keys[0])
  })

  it("queues nothing and opens no transaction when nobody has an address", async () => {
    const { db, $transaction } = dbWith()
    expect(await resendManagementLinks(db, [{ editToken: "t", volunteer: v("v2", null), event: ev, organizationId: "org-a" }])).toEqual({ sent: 0, failed: 0, skipped: 1 })
    expect($transaction).not.toHaveBeenCalled()
  })
})

describe("addSectorLeader", () => {
  const ctx = { organizationId: "org-a", actor, event: { id: "e1", title: "F", kind: "benevolat", organization: { slug: "a" } } }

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

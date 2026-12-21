// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

/**
 * Rolling window (#1922): whole weeks from 1 to 52 or null, saved under the workload's exclusive
 * lock so a sign-up running meanwhile judged the old window and the next one reads the new one.
 */

const guard = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: guard }))
vi.mock("@/lib/event-log", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/event-log")>()),
  adminActor: () => ({ type: "admin", id: "adm" }),
  logEvent: vi.fn(),
}))
vi.mock("@/lib/event-slug", () => ({ eventSlugFromTitle: () => ({ slug: "fete" }) }))

const patch = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

const owned = {
  id: "evt-1", title: "Épicerie", publicStatus: "published", isListed: true,
  startDate: new Date("2031-01-01T00:00:00Z"), endDate: new Date("2031-12-31T00:00:00Z"),
  publicInstructions: null, remindersEnabled: true, requirePhone: false, requireEmailConfirmation: false,
  shiftRosterEnabled: false, publicShiftView: "auto", overlapsAllowed: false, cancelDeadlineDays: null, cancelDeadlineHours: null,
  registrationsOpen: true, registrationOpensAt: null, registrationClosesAt: null, openWeeksAhead: null,
  organization: { timeZone: "Europe/Zurich", publicationApprovedAt: new Date() },
}

function makeUpdateDb() {
  const tx = {
    $executeRaw: vi.fn(),
    event: { update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...owned, ...data })) },
  }
  return {
    tx,
    event: { findFirst: vi.fn().mockResolvedValue(owned), update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...owned, ...data })) },
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  }
}

describe("PATCH /api/admin/events/[id] — openWeeksAhead (#1922)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("stores a new window under the workload's exclusive lock and logs it", async () => {
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    const { logEvent } = await import("@/lib/event-log")
    const db = makeUpdateDb()
    guard.mockResolvedValue({ db, organizationId: "org-a", session: {} })
    const res = await PATCH(patch("/api/admin/events/evt-1", { openWeeksAhead: 6 }), { params: Promise.resolve({ id: "evt-1" }) })
    expect(res.status).toBe(200)
    expect(db.$transaction).toHaveBeenCalled()
    expect(db.tx.$executeRaw).toHaveBeenCalled()
    expect(String((db.tx.$executeRaw.mock.calls[0][0] as TemplateStringsArray).join("?"))).toContain("pg_advisory_xact_lock(")
    expect(db.tx.event.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ openWeeksAhead: 6 }) }))
    expect(db.event.update).not.toHaveBeenCalled()
    expect(vi.mocked(logEvent).mock.calls[0][0]).toMatchObject({ changes: { openWeeksAhead: { from: null, to: 6 } } })
  })

  it("locks whenever the window is sent, even equal to the value read before (a concurrent edit may have changed it)", async () => {
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    const db = makeUpdateDb()
    guard.mockResolvedValue({ db, organizationId: "org-a", session: {} })
    expect((await PATCH(patch("/api/admin/events/evt-1", { openWeeksAhead: null }), { params: Promise.resolve({ id: "evt-1" }) })).status).toBe(200)
    expect(db.tx.$executeRaw).toHaveBeenCalled()
  })

  it("takes no lock when the window is not sent", async () => {
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    const db = makeUpdateDb()
    guard.mockResolvedValue({ db, organizationId: "org-a", session: {} })
    expect((await PATCH(patch("/api/admin/events/evt-1", { title: "Épicerie du quartier" }), { params: Promise.resolve({ id: "evt-1" }) })).status).toBe(200)
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  it("refuses anything but whole weeks from 1 to 52, before reading the event", async () => {
    const { PATCH } = await import("@/app/api/admin/events/[id]/route")
    for (const value of [0, 53, 2.5, "6", -1]) {
      const db = makeUpdateDb()
      guard.mockResolvedValue({ db, organizationId: "org-a", session: {} })
      const res = await PATCH(patch("/api/admin/events/evt-1", { openWeeksAhead: value }), { params: Promise.resolve({ id: "evt-1" }) })
      expect(res.status, String(value)).toBe(400)
      expect(db.event.findFirst).not.toHaveBeenCalled()
    }
  })
})

describe("POST /api/admin/events — openWeeksAhead (#1922)", () => {
  it("keeps a window sent at creation, and refuses one out of range", async () => {
    const { POST } = await import("@/app/api/admin/events/route")
    const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "evt-new", organization: { timeZone: null }, ...data }))
    const db = {
      organization: { findUnique: vi.fn().mockResolvedValue({ shiftRosterDefault: true, sectorsDefault: false, shiftSwapsDefault: false, workloadPolicyDefault: null, timeZone: null }) },
      event: { findFirst: vi.fn().mockResolvedValue(null), create },
      shiftRecurrence: { create: vi.fn() }, shift: { createMany: vi.fn() }, $transaction: vi.fn(),
    }
    guard.mockResolvedValue({ db, organizationId: "org-a", session: {} })
    const post = (body: unknown) => new Request("http://localhost/api/admin/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    expect((await POST(post({ title: "Épicerie", startDate: "2031-01-01", endDate: "2031-12-31", openWeeksAhead: 8 }))).status).toBe(201)
    expect(create.mock.calls[0][0].data).toMatchObject({ openWeeksAhead: 8 })
    expect((await POST(post({ title: "Épicerie", startDate: "2031-01-01", endDate: "2031-12-31", openWeeksAhead: 60 }))).status).toBe(400)
  })
})

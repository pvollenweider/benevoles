// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextResponse } from "next/server"
import { createEventRecord } from "@/lib/event-create"
import { describeChanges } from "@/lib/event-log-narrative"

/** The kind of an event (#2049): chosen on the event, and by default on the organisation. */

const guard = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: guard }))
vi.mock("@/lib/event-log", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/event-log")>()),
  logEvent: vi.fn(),
}))
const lock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/workload-guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workload-guard")>()),
  lockWorkloadExclusive: lock,
}))
const orgUpdate = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({ organization: { findUnique: async () => null, update: orgUpdate } }) },
}))

const json = (url: string, body: unknown) => new Request(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

const owned = {
  id: "evt-1", title: "Yoga", kind: "benevolat", publicStatus: "published", isListed: true,
  startDate: new Date("2031-01-01T00:00:00Z"), endDate: new Date("2031-12-31T00:00:00Z"),
  organization: { timeZone: "Europe/Zurich", publicationApprovedAt: new Date() },
}

async function patchEvent(body: unknown) {
  const { PATCH } = await import("@/app/api/admin/events/[id]/route")
  const update = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...owned, ...data }))
  const event = { findFirst: vi.fn().mockResolvedValue(owned), update }
  guard.mockResolvedValue({ db: { event, $transaction: (fn: (tx: unknown) => unknown) => fn({ event }) }, organizationId: "org-a", session: {} })
  return { status: (await PATCH(json("http://localhost/api/admin/events/evt-1", body), { params: Promise.resolve({ id: "evt-1" }) })).status, update }
}

beforeEach(() => vi.clearAllMocks())

describe("PATCH /api/admin/events/[id] — kind", () => {
  it("saves the kind alone, under the workload lock, and logs it in words", async () => {
    const { logEvent } = await import("@/lib/event-log")
    const { status, update } = await patchEvent({ kind: "activite" })
    expect(status).toBe(200)
    // Nothing of what is hidden is touched.
    expect(update).toHaveBeenCalledWith({ where: { id: "evt-1" }, data: { kind: "activite" } })
    expect(lock).toHaveBeenCalledWith(expect.anything(), "evt-1")
    const { changes } = vi.mocked(logEvent).mock.calls[0][0]
    expect(changes).toEqual({ kind: { from: "benevolat", to: "activite" } })
    expect(describeChanges(textsOf("eventLogEntries"), changes as Parameters<typeof describeChanges>[1])).toEqual(["type d'événement : bénévolat → activité"])
  })

  it("refuses any other value", async () => {
    for (const kind of ["cours", "", null, true]) {
      const { status, update } = await patchEvent({ kind })
      expect(status).toBe(400)
      expect(update).not.toHaveBeenCalled()
    }
  })
})

describe("a new event", () => {
  const create = async (kind: string | undefined, eventKindDefault: string | null) => {
    const db = {
      event: { findFirst: async () => null, create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "e", ...data })) },
      organization: { findUnique: async () => ({ eventKindDefault }) },
    }
    const made = await createEventRecord(db, "org-a", { title: "Yoga", startDate: "2031-01-01", endDate: "2031-01-02", ...(kind ? { kind } : {}) })
    return made.ok && made.event.kind
  }

  it("takes the kind chosen, else the organisation's default, else volunteering", async () => {
    expect(await create("benevolat", "activite")).toBe("benevolat")
    expect(await create("activite", "benevolat")).toBe("activite")
    expect(await create(undefined, "activite")).toBe("activite")
    expect(await create(undefined, null)).toBe("benevolat")
  })
})

describe("PATCH /api/admin/settings/organization — eventKindDefault", () => {
  const patchOrg = async (body: unknown) => (await import("@/app/api/admin/settings/organization/route")).PATCH(json("http://localhost/api/admin/settings/organization", body))
  beforeEach(() => {
    guard.mockResolvedValue({ organizationId: "org-a", session: { user: { id: "admin-1" } } })
    orgUpdate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ name: "Org", slug: "org", ...data }))
  })

  it("saves it on the caller's organisation only", async () => {
    expect((await patchOrg({ eventKindDefault: "activite" })).status).toBe(200)
    expect(orgUpdate).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "org-a" }, data: { eventKindDefault: "activite" } }))
  })

  it("refuses any other value, and anyone but an owner", async () => {
    for (const eventKindDefault of ["cours", "", null, ["activite"]]) expect((await patchOrg({ eventKindDefault })).status).toBe(400)
    guard.mockResolvedValue(NextResponse.json({ error: "Réservé aux propriétaires." }, { status: 403 }))
    expect((await patchOrg({ eventKindDefault: "activite" })).status).toBe(403)
    expect(guard).toHaveBeenLastCalledWith("owner")
    expect(orgUpdate).not.toHaveBeenCalled()
  })
})

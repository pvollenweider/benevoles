// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"
import { eventKindOf } from "@/lib/event-kind"
import { duplicatePlan, type DuplicableEvent } from "@/lib/event-duplicate"

/** The kind of an event (#2049): a new event starts with the organisation's, a copy keeps its source's. */

const guard = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: guard }))
vi.mock("@/lib/event-log", () => ({ adminActor: () => ({ type: "admin", id: "adm" }), logEvent: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { organization: { findUnique: async () => null } } }))

const post = (url: string, body: unknown) => new Request(`http://localhost${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

function makeDb(eventKindDefault: string | undefined) {
  return {
    organization: { findUnique: vi.fn().mockResolvedValue({ eventKindDefault }) },
    event: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "evt-new", organization: { timeZone: null }, ...data })),
    },
    $transaction: vi.fn(async function (this: unknown, fn: (tx: unknown) => unknown) { return fn(this) }),
  }
}

describe("the kind of an event", () => {
  beforeEach(() => vi.clearAllMocks())

  it("is « Bénévolat » for anything unknown", () => {
    expect(["activite", "benevolat", "cours", "", null, undefined].map(eventKindOf)).toEqual(["activite", ...Array(5).fill("benevolat")])
  })

  it.each([["activite", "activite"], ["benevolat", "benevolat"], [undefined, "benevolat"]])("starts with the organisation's default (%s), from the form and from a template", async (byDefault, kind) => {
    for (const [url, load, body] of [
      ["/api/admin/events", () => import("@/app/api/admin/events/route"), { title: "Cours", startDate: "2031-06-06", endDate: "2031-06-06" }],
      ["/api/admin/events/from-template", () => import("@/app/api/admin/events/from-template/route"), { templateId: "buvette", startDate: "2031-08-01" }],
    ] as const) {
      const db = makeDb(byDefault)
      guard.mockResolvedValue({ db, organizationId: "org-a", session: {} })
      const { POST } = await load()
      expect((await POST(post(url, body))).status, url).toBe(201)
      expect(db.event.create.mock.calls[0][0].data.kind, url).toBe(kind)
    }
  })

  it("follows a copy, with or without the settings", () => {
    const source = { title: "Cours", startDate: new Date("2031-06-06"), endDate: new Date("2031-06-06"), showSchedule: [], shifts: [], pages: [], leaders: [], kind: "activite" } as unknown as DuplicableEvent
    for (const settings of [true, false]) expect(duplicatePlan(source, { copy: { settings } }).event.kind).toBe("activite")
    expect(duplicatePlan({ ...source, kind: undefined }, {}).event.kind).toBe("benevolat")
  })
})

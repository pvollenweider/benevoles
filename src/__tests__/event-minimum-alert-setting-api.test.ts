// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

/** Alert under the minimum (#1924): 1 to 3 days or null, saved and logged; anything else refused. */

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
  registrationsOpen: true, registrationOpensAt: null, registrationClosesAt: null, openWeeksAhead: null, minimumAlertDays: null,
  organization: { timeZone: "Europe/Zurich", publicationApprovedAt: new Date() },
}

const call = async (body: unknown) => {
  const { PATCH } = await import("@/app/api/admin/events/[id]/route")
  const update = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...owned, ...data }))
  guard.mockResolvedValue({ db: { event: { findFirst: vi.fn().mockResolvedValue(owned), update } }, organizationId: "org-a", session: {} })
  const res = await PATCH(patch("/api/admin/events/evt-1", body), { params: Promise.resolve({ id: "evt-1" }) })
  return { status: res.status, update }
}

describe("PATCH /api/admin/events/[id] — minimumAlertDays (#1924)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("saves a delay and writes it in the event's log", async () => {
    const { logEvent } = await import("@/lib/event-log")
    const { status, update } = await call({ minimumAlertDays: 2 })
    expect(status).toBe(200)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ minimumAlertDays: 2 }) }))
    expect(vi.mocked(logEvent).mock.calls[0][0]).toMatchObject({ changes: { minimumAlertDays: { from: null, to: 2 } } })
  })

  it("accepts null and refuses a delay outside 1 to 3 whole days", async () => {
    expect((await call({ minimumAlertDays: null })).status).toBe(200)
    for (const bad of [0, 4, 1.5, "2"]) {
      const { status, update } = await call({ minimumAlertDays: bad })
      expect(status).toBe(400)
      expect(update).not.toHaveBeenCalled()
    }
  })
})

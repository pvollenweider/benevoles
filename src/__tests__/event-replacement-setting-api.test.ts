// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"

/** Replacement calls (#1927): the event's setting is a boolean, saved and logged. */

const guard = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: guard }))
vi.mock("@/lib/event-log", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/event-log")>()),
  logEvent: vi.fn(),
}))

const owned = {
  id: "evt-1", title: "Refuge", publicStatus: "published", isListed: true, replacementCallsEnabled: false,
  startDate: new Date("2031-01-01T00:00:00Z"), endDate: new Date("2031-12-31T00:00:00Z"),
  organization: { timeZone: "Europe/Zurich", publicationApprovedAt: new Date() },
}

async function call(body: unknown) {
  const { PATCH } = await import("@/app/api/admin/events/[id]/route")
  const update = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...owned, ...data }))
  guard.mockResolvedValue({ db: { event: { findFirst: vi.fn().mockResolvedValue(owned), update } }, organizationId: "org-a", session: {} })
  const req = new Request("http://localhost/api/admin/events/evt-1", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  return { status: (await PATCH(req, { params: Promise.resolve({ id: "evt-1" }) })).status, update }
}

describe("PATCH /api/admin/events/[id] — replacementCallsEnabled (#1927)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("saves the setting and writes it in the event's log", async () => {
    const { logEvent } = await import("@/lib/event-log")
    const { status, update } = await call({ replacementCallsEnabled: true })
    expect(status).toBe(200)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ replacementCallsEnabled: true }) }))
    expect(vi.mocked(logEvent).mock.calls[0][0]).toMatchObject({ changes: { replacementCallsEnabled: { from: false, to: true } } })
  })

  it("refuses anything but a boolean", async () => {
    const { status, update } = await call({ replacementCallsEnabled: "oui" })
    expect(status).toBe(400)
    expect(update).not.toHaveBeenCalled()
  })
})

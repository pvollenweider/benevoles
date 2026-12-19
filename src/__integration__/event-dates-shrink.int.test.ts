// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

/**
 * New event dates against a real PostgreSQL (#1786): a period that would leave live shifts outside
 * it is refused, nothing changes; cancelled shifts don't count.
 */

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
const guard = vi.hoisted(() => ({ value: null as unknown }))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: async () => guard.value }))

import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { PATCH as editEvent } from "@/app/api/admin/events/[id]/route"

const url = process.env.DATABASE_URL
const tag = `int-event-dates-${Date.now()}`

describe.skipIf(!url)("shortening an event's dates", () => {
  let orgId = ""
  let n = 0

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: tag, timeZone: "Europe/Zurich", publicationApprovedAt: new Date() } })).id
    guard.value = { db: getOrgClient(orgId), organizationId: orgId, session: { user: { id: "admin-1", email: `${tag}-admin@example.org` } } }
  })

  afterAll(async () => {
    if (orgId) {
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.delete({ where: { id: orgId } })
    }
  })

  const patch = (id: string, body: Record<string, unknown>) => editEvent(
    new Request(`http://localhost/api/admin/events/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  )
  async function eventWithShifts(days: { day: string; status?: string }[]) {
    const e = await prisma.event.create({
      data: { organizationId: orgId, slug: `${tag}-e${n++}`, title: "Festival", publicStatus: "draft", startDate: new Date("2031-07-03"), endDate: new Date("2031-07-08") },
    })
    for (const { day, status } of days) {
      await prisma.shift.create({ data: { eventId: e.id, roleName: `Poste ${n++}`, label: "Bar", date: new Date(`${day}T00:00:00Z`), startTime: "10:00", endTime: "12:00", capacity: 2, status: status ?? "open" } })
    }
    return e
  }

  it("refuses dates that leave a live shift outside, naming its day, and keeps the stored ones", async () => {
    const e = await eventWithShifts([{ day: "2031-07-04" }, { day: "2031-07-08" }])
    const res = await patch(e.id, { endDate: "2031-07-07" })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ code: "shifts_outside_dates", error: expect.stringContaining("08.07.2031") })
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: e.id } })
    expect(stored.endDate.toISOString().slice(0, 10)).toBe("2031-07-08")
  })

  it("accepts dates that still hold every live shift, a cancelled one outside included", async () => {
    const e = await eventWithShifts([{ day: "2031-07-04" }, { day: "2031-07-08", status: "cancelled" }])
    expect((await patch(e.id, { startDate: "2031-07-04", endDate: "2031-07-07" })).status).toBe(200)
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: e.id } })
    expect([stored.startDate.toISOString().slice(0, 10), stored.endDate.toISOString().slice(0, 10)]).toEqual(["2031-07-04", "2031-07-07"])
  })
})

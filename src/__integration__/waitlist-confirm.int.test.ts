// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

/**
 * Accepting a place offered from the waitlist (#1783) against a real PostgreSQL: the place must not
 * clash with a mission the person already holds on the event, like a sign-up; the offer then stays.
 */

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
vi.mock("@/lib/notifications/outbox", async (orig) => ({
  ...(await orig<typeof import("@/lib/notifications/outbox")>()),
  deliverAfterResponse: vi.fn(),
}))

import { prisma } from "@/lib/prisma"
import { generateToken } from "@/lib/utils"
import { registrationToken } from "@/lib/token-vault"
import { POST as waitlistConfirm } from "@/app/api/public/waitlist/[token]/confirm/route"

const url = process.env.DATABASE_URL
const tag = `int-waitlist-confirm-${Date.now()}`

describe.skipIf(!url)("waitlist offer acceptance", () => {
  let orgId = ""
  let n = 0

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: tag, timeZone: "Europe/Zurich", publicationApprovedAt: new Date() } })).id
  })

  afterAll(async () => {
    if (orgId) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.delete({ where: { id: orgId } })
    }
  })

  const event = (overlapsAllowed = false) => prisma.event.create({
    data: { organizationId: orgId, slug: `${tag}-e${n++}`, title: "Festival", publicStatus: "published", startDate: new Date("2031-07-03"), endDate: new Date("2031-07-08"), overlapsAllowed },
  })
  const shift = (eventId: string, start: string, end: string, label: string) =>
    prisma.shift.create({ data: { eventId, roleName: `Poste ${n++}`, label, date: new Date("2031-07-04T00:00:00Z"), startTime: start, endTime: end, capacity: 1, waitlistEnabled: true } })
  const person = () => prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Léa", lastName: "Favre", email: `${tag}-${n++}@example.org` } })
  const offer = async (eventId: string, shiftId: string, volunteerId: string) => {
    const token = generateToken()
    const reg = await prisma.registration.create({
      data: { eventId, shiftId, volunteerId, status: "offered", waitingPosition: 1, waitingExpiresAt: new Date(Date.now() + 3600_000), ...registrationToken.data(token) },
    })
    return { reg, token }
  }
  const accept = (token: string) => waitlistConfirm(
    new Request(`http://localhost/api/public/waitlist/${token}/confirm`, { method: "POST", headers: { "x-forwarded-for": `${tag}-${n++}` } }),
    { params: Promise.resolve({ token }) },
  )

  it("refuses an offer that clashes with a mission held, and keeps the offer", async () => {
    const e = await event()
    const bar = await shift(e.id, "14:00", "18:00", "Bar")
    const caisse = await shift(e.id, "16:00", "20:00", "Caisse")
    const p = await person()
    await prisma.registration.create({ data: { eventId: e.id, shiftId: bar.id, volunteerId: p.id, status: "active", ...registrationToken.data(generateToken()) } })
    const { reg, token } = await offer(e.id, caisse.id, p.id)
    const res = await accept(token)
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain("Bar")
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: reg.id } })).status).toBe("offered")
  })

  it("accepts an offer that fits, and one on an event that allows overlaps", async () => {
    const e = await event()
    const bar = await shift(e.id, "10:00", "12:00", "Bar")
    const caisse = await shift(e.id, "16:00", "20:00", "Caisse")
    const p = await person()
    await prisma.registration.create({ data: { eventId: e.id, shiftId: bar.id, volunteerId: p.id, status: "active", ...registrationToken.data(generateToken()) } })
    const { reg, token } = await offer(e.id, caisse.id, p.id)
    expect((await accept(token)).status).toBe(200)
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: reg.id } })).status).toBe("active")

    const open = await event(true)
    const a = await shift(open.id, "14:00", "18:00", "Bar")
    const b = await shift(open.id, "16:00", "20:00", "Caisse")
    const q = await person()
    await prisma.registration.create({ data: { eventId: open.id, shiftId: a.id, volunteerId: q.id, status: "active", ...registrationToken.data(generateToken()) } })
    const second = await offer(open.id, b.id, q.id)
    expect((await accept(second.token)).status).toBe(200)
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest"

/**
 * Public sign-up over several shifts against a real Postgres (#1838): the places taken and the
 * waiting positions come from two grouped queries for the whole selection. Each shift still gets
 * its own answer: a free place, the next waiting position after the existing ones, and a full
 * shift without a waitlist refuses the whole selection.
 */

vi.mock("@/lib/notifications/channels/email", () => ({ emailChannel: { send: vi.fn().mockResolvedValue({ ok: true }) } }))
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
vi.mock("@/lib/notifications/outbox", async (orig) => ({
  ...(await orig<typeof import("@/lib/notifications/outbox")>()),
  deliverAfterResponse: vi.fn(),
}))

import { prisma } from "@/lib/prisma"
import { POST as publicSignup } from "@/app/api/public/registrations/route"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-placement-${Date.now()}`

describe.skipIf(!url)("public sign-up places on Postgres (#1838)", () => {
  let orgId = ""
  let n = 0

  beforeAll(async () => {
    orgId = (await prisma.organization.create({
      data: { name: `Asso ${tag}`, slug: tag, timeZone: "Europe/Zurich", publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() },
    })).id
  })
  afterAll(async () => {
    if (orgId) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
      await prisma.emailLimitHit.deleteMany({ where: { organizationId: orgId } })
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.deleteMany({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  const member = () => prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Nadia", lastName: `Rochat ${++n}`, email: `${tag}-${n}@example.org` } })
  const hold = (eventId: string, shiftId: string, volunteerId: string, status: string, waitingPosition: number | null = null) =>
    prisma.registration.create({ data: { eventId, shiftId, volunteerId, status, waitingPosition, source: "public_form", ...registrationToken.data(generateToken()) } })
  const signup = (eventId: string, shiftIds: string[], email: string, ip: string) => publicSignup(new Request("http://localhost/api/public/registrations", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ eventId, shiftIds, firstName: "Léo", lastName: "Favre", email, consent: true, charterAccepted: true }),
  }))

  it("answers each shift of the selection from the grouped counts", async () => {
    const event = await prisma.event.create({
      data: { organizationId: orgId, slug: `${tag}-a`, title: "Fête", publicStatus: "published", overlapsAllowed: true, startDate: new Date("2031-06-01"), endDate: new Date("2031-06-02") },
    })
    const shift = (label: string, capacity: number, waitlistEnabled: boolean, date = "2031-06-01") => prisma.shift.create({
      data: { eventId: event.id, roleName: "Accueil", label, date: new Date(date), startTime: "08:00", endTime: "10:00", capacity, waitlistEnabled },
    })
    const open = await shift("Libre", 2, false)
    const queued = await shift("Liste d'attente", 1, true, "2031-06-02")
    const [a, b, c] = [await member(), await member(), await member()]
    await hold(event.id, open.id, a.id, "active")
    await hold(event.id, queued.id, a.id, "active")
    await hold(event.id, queued.id, b.id, "waiting", 1)
    await hold(event.id, queued.id, c.id, "waiting", 4)

    const res = await signup(event.id, [open.id, queued.id], `${tag}-new@example.org`, `${tag}-ip-1`)
    expect(res.status).toBe(201)
    const mine = await prisma.registration.findMany({ where: { eventId: event.id, volunteer: { email: `${tag}-new@example.org` } }, select: { shiftId: true, status: true, waitingPosition: true } })
    // One place left on the first shift; the second is full, so the next position after 4.
    expect(mine.find((r) => r.shiftId === open.id)).toMatchObject({ status: "active" })
    expect(mine.find((r) => r.shiftId === queued.id)).toMatchObject({ status: "waiting", waitingPosition: 5 })

    // The first shift is now full and has no waitlist: the whole selection is refused.
    const full = await signup(event.id, [open.id, queued.id], `${tag}-late@example.org`, `${tag}-ip-2`)
    expect(full.status).toBe(409)
    expect(await prisma.registration.count({ where: { eventId: event.id, volunteer: { email: `${tag}-late@example.org` } } })).toBe(0)
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

/**
 * Cancelling a shift ends every registration still alive on it (#1784), against a real PostgreSQL:
 * the waitlist, an offer not yet accepted and a reservation waiting for its email confirmation
 * too, so none of them can become a place on a cancelled shift.
 */

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
vi.mock("@/lib/notifications/outbox", async (orig) => ({
  ...(await orig<typeof import("@/lib/notifications/outbox")>()),
  deliverAfterResponse: vi.fn(),
}))

import { prisma } from "@/lib/prisma"
import { generateToken } from "@/lib/utils"
import { registrationToken } from "@/lib/token-vault"
import { cancelShift } from "@/lib/shift-cancel"
import { NOTIFIED_COMMITTED_STATUSES } from "@/lib/registration-capacity"
import { POST as waitlistConfirm } from "@/app/api/public/waitlist/[token]/confirm/route"

const url = process.env.DATABASE_URL
const tag = `int-shift-cancel-${Date.now()}`

describe.skipIf(!url)("shift cancellation cascade", () => {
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

  const person = (first: string) => prisma.volunteer.create({ data: { organizationId: orgId, firstName: first, lastName: "Rochat", email: `${tag}-${n++}@example.org` } })

  it("cancels the waitlist, the offer and the unconfirmed reservation, and emails only the place held", async () => {
    const e = await prisma.event.create({
      data: { organizationId: orgId, slug: `${tag}-e`, title: "Festival", publicStatus: "published", startDate: new Date("2031-07-03"), endDate: new Date("2031-07-08") },
    })
    await prisma.shift.create({ data: { eventId: e.id, roleName: "Accueil", label: "Accueil", date: new Date("2031-07-04T00:00:00Z"), startTime: "08:00", endTime: "10:00", capacity: 2 } })
    const bar = await prisma.shift.create({ data: { eventId: e.id, roleName: "Bar", label: "Bar", date: new Date("2031-07-04T00:00:00Z"), startTime: "14:00", endTime: "18:00", capacity: 1, waitlistEnabled: true } })
    const [nadia, luca, sofia, lea] = [await person("Nadia"), await person("Luca"), await person("Sofia"), await person("Léa")]
    const reg = (volunteerId: string, status: string, extra: Record<string, unknown> = {}, token = generateToken()) =>
      prisma.registration.create({ data: { eventId: e.id, shiftId: bar.id, volunteerId, status, ...extra, ...registrationToken.data(token) } })
    await reg(nadia.id, "active")
    const waiting = await reg(luca.id, "waiting", { waitingPosition: 2 })
    const offerToken = generateToken()
    const offered = await reg(sofia.id, "offered", { waitingPosition: 1, waitingExpiresAt: new Date(Date.now() + 3600_000) }, offerToken)
    const unconfirmed = await reg(lea.id, "unconfirmed")

    const shift = await prisma.shift.findUniqueOrThrow({
      where: { id: bar.id },
      include: {
        event: { select: { id: true, title: true, slug: true, organizationId: true, organization: { select: { slug: true } } } },
        registrations: { where: { status: { in: [...NOTIFIED_COMMITTED_STATUSES] } }, include: { volunteer: true } },
      },
    })
    expect(await cancelShift(shift, { type: "admin", id: "admin-1" })).toMatchObject({ cancelledRegistrations: 1, notified: 1 })

    const after = await prisma.registration.findMany({ where: { shiftId: bar.id }, select: { id: true, status: true, waitingPosition: true, waitingExpiresAt: true } })
    expect(after.every((r) => r.status === "cancelled")).toBe(true)
    expect(after.find((r) => r.id === offered.id)).toMatchObject({ waitingPosition: null, waitingExpiresAt: null })
    const logged = await prisma.eventLog.findMany({ where: { eventId: e.id, action: "registration.cancelled" }, select: { entityId: true } })
    expect(logged.map((l) => l.entityId)).toEqual(expect.arrayContaining([waiting.id, offered.id, unconfirmed.id]))
    expect(await prisma.notificationOutbox.count({ where: { organizationId: orgId, dedupeKey: { startsWith: "shift_cancelled:" } } })).toBe(1)

    // The offer email's link takes nothing on the cancelled shift.
    const res = await waitlistConfirm(new Request(`http://localhost/api/public/waitlist/${offerToken}/confirm`, { method: "POST", headers: { "x-forwarded-for": `${tag}-ip` } }), { params: Promise.resolve({ token: offerToken }) })
    expect(res.status).toBe(404)
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, afterAll } from "vitest"

/**
 * The admin « resend personal link » against a real Postgres (#1844): queued in the outbox with
 * the link date in one transaction of the organisation's client, one email per volunteer, and a
 * second click within ten minutes queues nothing more.
 */

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
vi.mock("@/lib/notifications/outbox", async (orig) => ({ ...(await orig<typeof import("@/lib/notifications/outbox")>()), deliverAfterResponse: vi.fn() }))

import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { resendManagementLinks } from "@/lib/admin-registration-actions"
import { openPayload } from "@/lib/notifications/outbox"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-resend-${Date.now()}`

describe.skipIf(!url)("admin link resend on Postgres (#1844)", () => {
  let orgId = ""
  afterAll(async () => {
    if (orgId) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.deleteMany({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  it("queues one email per volunteer, stamps the link date, and ignores a double click", async () => {
    orgId = (await prisma.organization.create({ data: { name: tag, slug: tag } })).id
    const event = await prisma.event.create({ data: { organizationId: orgId, slug: `${tag}-e`, title: "Fête", startDate: new Date("2031-06-01"), endDate: new Date("2031-06-01") } })
    const shifts = await Promise.all(["Bar", "Caisse"].map((label) => prisma.shift.create({ data: { eventId: event.id, roleName: "Accueil", label, date: new Date("2031-06-01"), startTime: "08:00", endTime: "10:00", capacity: 5 } })))
    const ana = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Ana", lastName: "Rochat", email: `${tag}-ana@example.org` } })
    const ben = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Ben", lastName: "Favre", email: null } })
    const reg = (shiftId: string, volunteerId: string) => {
      const token = generateToken()
      return prisma.registration.create({ data: { eventId: event.id, shiftId, volunteerId, status: "active", source: "public_form", ...registrationToken.data(token) } }).then((r) => ({ ...r, token }))
    }
    const rows = [await reg(shifts[0].id, ana.id), await reg(shifts[1].id, ana.id), await reg(shifts[0].id, ben.id)]
    const targets = rows.map((r) => ({
      editToken: r.token,
      volunteer: r.volunteerId === ana.id ? ana : ben,
      event: { id: event.id, title: event.title, organization: { slug: tag } },
      organizationId: orgId,
    }))
    const db = getOrgClient(orgId)

    // One second into a ten-minute window, so the double click below falls in the same one.
    const now = new Date(Math.floor(Date.now() / 600_000) * 600_000 + 1_000)
    expect(await resendManagementLinks(db, targets, now)).toEqual({ sent: 1, failed: 0, skipped: 1 })
    const queued = await prisma.notificationOutbox.findMany({ where: { organizationId: orgId } })
    expect(queued).toHaveLength(1)
    expect(openPayload(queued[0].payload)).toMatchObject({ kind: "registration_link_resend", volunteerId: ana.id, recipient: { email: ana.email } })
    // Both of Ana's registrations carry the date; Ben has no address, nothing changes for him.
    const stamped = await prisma.registration.findMany({ where: { eventId: event.id }, select: { volunteerId: true, linkEmailedAt: true } })
    expect(stamped.filter((r) => r.volunteerId === ana.id).every((r) => r.linkEmailedAt?.getTime() === now.getTime())).toBe(true)
    expect(stamped.find((r) => r.volunteerId === ben.id)?.linkEmailedAt).toBeNull()

    // A double click a few seconds later: the same dedupe key, nothing more queued.
    await resendManagementLinks(db, targets, new Date(now.getTime() + 5_000))
    expect(await prisma.notificationOutbox.count({ where: { organizationId: orgId } })).toBe(1)
  })
})

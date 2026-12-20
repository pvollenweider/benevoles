// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { prisma } from "@/lib/prisma"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"
import { recordShiftDecline } from "@/lib/shift-decline-write"

/**
 * « Je ne peux pas » against a real Postgres (#1799): written under the shift's lock, and refused
 * when the person holds a live registration on the shift by then (a sign-up that committed after
 * the page was read), so nobody is both registered and listed as « ne peut pas ».
 */

const url = process.env.DATABASE_URL
const tag = `int-shift-decline-${Date.now()}`

describe.skipIf(!url)("recordShiftDecline on Postgres (#1799)", () => {
  let orgId = ""
  let eventId = ""

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: tag, timeZone: "Europe/Zurich", publicationApprovedAt: new Date() } })).id
    eventId = (await prisma.event.create({
      data: { organizationId: orgId, slug: `${tag}-e`, title: "Fête", publicStatus: "published", startDate: new Date("2031-07-03"), endDate: new Date("2031-07-08") },
    })).id
  })

  afterAll(async () => {
    if (orgId) {
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.delete({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  async function setup(email: string) {
    const shift = await prisma.shift.create({
      data: { eventId, roleName: "Accueil", label: "Accueil", date: new Date("2031-07-04T00:00:00Z"), startTime: "10:00", endTime: "12:00", capacity: 3 },
    })
    const volunteer = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Noé", lastName: "Favre", email } })
    return { shiftId: shift.id, volunteerId: volunteer.id }
  }

  it("writes the answer once", async () => {
    const { shiftId, volunteerId } = await setup(`${tag}-once@example.org`)
    expect(await recordShiftDecline({ eventId, shiftId, volunteerId })).toEqual({ created: true })
    expect(await recordShiftDecline({ eventId, shiftId, volunteerId })).toEqual({ created: false })
    expect(await prisma.shiftDecline.count({ where: { shiftId, volunteerId } })).toBe(1)
  })

  it("refuses it once the person holds the shift, and writes nothing", async () => {
    const { shiftId, volunteerId } = await setup(`${tag}-taken@example.org`)
    await prisma.registration.create({ data: { eventId, shiftId, volunteerId, status: "active", ...registrationToken.data(generateToken()) } })
    expect(await recordShiftDecline({ eventId, shiftId, volunteerId })).toEqual({ created: false, registered: "active" })
    expect(await prisma.shiftDecline.count({ where: { shiftId, volunteerId } })).toBe(0)
  })
})

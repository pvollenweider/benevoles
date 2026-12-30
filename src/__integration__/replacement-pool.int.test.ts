// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"
import { renewMemberLinks } from "@/lib/member-address-revocation"
import { inReplacementPool, joinReplacementPool, leaveReplacementPool } from "@/lib/replacement-pool-server"

/**
 * « Je peux dépanner » against a real Postgres (#1927): one row per person and event, and an
 * agreement asked while the event is being anonymised waits for it, then is refused.
 */

const url = process.env.DATABASE_URL
const tag = `int-replacement-pool-${Date.now()}`

describe.skipIf(!url)("replacement pool on Postgres (#1927)", () => {
  let orgId = ""

  beforeAll(async () => { orgId = (await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: tag } })).id })
  afterAll(async () => {
    if (orgId) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.delete({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  async function setup(slug: string, replacementCallsEnabled = true) {
    const event = await prisma.event.create({ data: { organizationId: orgId, slug: `${tag}-${slug}`, title: "Fête", startDate: new Date("2031-07-03"), endDate: new Date("2031-07-03"), replacementCallsEnabled } })
    const volunteer = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Noé", lastName: "Favre", email: `${tag}-${slug}@example.org` } })
    const shift = await prisma.shift.create({ data: { eventId: event.id, roleName: "Bar", label: "Bar", date: new Date("2031-07-03"), startTime: "10:00", endTime: "12:00", capacity: 3 } })
    const token = generateToken()
    await prisma.registration.create({ data: { eventId: event.id, shiftId: shift.id, volunteerId: volunteer.id, status: "active", ...registrationToken.data(token) } })
    return { who: { eventId: event.id, volunteerId: volunteer.id }, token }
  }
  const actions = async (eventId: string) => (await prisma.eventLog.findMany({ where: { eventId }, orderBy: { createdAt: "asc" }, select: { action: true } })).map((l) => l.action)

  it("agrees once however many times it is asked at once, then takes it back, option off or not", async () => {
    const { who, token } = await setup("once")
    const results = await Promise.all([1, 2, 3].map(() => joinReplacementPool({ ...who, token })))
    expect(results.sort()).toEqual(["already", "already", "joined"])
    await prisma.event.update({ where: { id: who.eventId }, data: { replacementCallsEnabled: false } })
    expect(await leaveReplacementPool(who)).toBe(true)
    expect(await leaveReplacementPool(who)).toBe(false)
    expect(await inReplacementPool(who)).toBe(false)
    expect(await joinReplacementPool({ ...who, token })).toBe("closed")
    expect(await actions(who.eventId)).toEqual(["replacement_pool.joined", "replacement_pool.left"])
  })

  it("is closed on an activity (#2049), and open again once the event is volunteering", async () => {
    const { who, token } = await setup("activity")
    await prisma.event.update({ where: { id: who.eventId }, data: { kind: "activite" } })
    expect(await joinReplacementPool({ ...who, token })).toBe("closed")
    await prisma.event.update({ where: { id: who.eventId }, data: { kind: "benevolat" } })
    expect(await joinReplacementPool({ ...who, token })).toBe("joined")
  })

  it("ends with the address it was given for, and the old link can't agree again", async () => {
    const { who, token } = await setup("address")
    await joinReplacementPool({ ...who, token })
    await prisma.$transaction((tx) => renewMemberLinks(tx, {
      organizationId: orgId, volunteer: { id: who.volunteerId, firstName: "Noé", lastName: "Favre", active: true },
      oldEmail: `${tag}-address@example.org`, newEmail: `${tag}-new@example.org`, now: new Date(),
    }))
    expect(await inReplacementPool(who)).toBe(false)
    expect(await joinReplacementPool({ ...who, token })).toBe("closed")
  })

  it("waits for an anonymisation under way, then writes neither a row nor a log entry", async () => {
    const { who, token } = await setup("race")
    let joining: Promise<string> | undefined
    await prisma.$transaction(async (tx) => {
      await tx.event.update({ where: { id: who.eventId }, data: { personalDataAnonymizedAt: new Date() } })
      joining = joinReplacementPool({ ...who, token })
      expect(await Promise.race([joining, new Promise((r) => setTimeout(() => r("waiting"), 300))])).toBe("waiting")
      await tx.replacementPoolMember.deleteMany({ where: { eventId: who.eventId } })
    })
    expect(await joining).toBe("closed")
    expect(await inReplacementPool(who)).toBe(false)
    expect(await actions(who.eventId)).toEqual([])
  })
})

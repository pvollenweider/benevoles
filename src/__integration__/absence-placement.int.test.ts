// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest"

// The offer's email is delivered after the response: no request scope here.
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))

/**
 * A declared absence blocks placements on the organisation's side (#1923), against a real Postgres:
 * an organiser's placement needs the absence acknowledged, on every event (with or without dated
 * availability), and the acknowledgement is logged; the waitlist never offers a spot to someone
 * absent that day, the next person gets it.
 */

import { prisma } from "@/lib/prisma"
import { outsideAnswer } from "@/lib/availability-answer"
import { AvailabilityAckError, checkAvailabilityAcks, logAvailabilityAcks, readAvailabilityGate } from "@/lib/availability-assist-data"
import { promoteNextInWaitlist } from "@/lib/waitlist"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-absence-place-${Date.now()}`
const NOW = new Date("2031-03-01T08:00:00Z")
const TZ = "Europe/Zurich"

describe.skipIf(!url)("declared absences block placements (#1923)", () => {
  let orgId = ""
  let n = 0

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: tag, timeZone: TZ, publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() } })).id
  })
  afterAll(async () => {
    await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
    await prisma.event.deleteMany({ where: { organizationId: orgId } })
    await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
    await prisma.organization.deleteMany({ where: { id: orgId } })
    await prisma.$disconnect()
  })

  const event = () => prisma.event.create({
    data: { organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published", startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31") },
  })
  const shift = (eventId: string, day: string, capacity = 2) => prisma.shift.create({ data: { eventId, roleName: "Caisse", label: "Caisse", date: new Date(day), startTime: "17:00", endTime: "20:00", capacity, waitlistEnabled: true } })
  const member = () => prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Lukas", lastName: `Meier ${++n}`, email: `${tag}-${n}@example.org` } })
  const absent = (volunteerId: string, fromDay: string, untilDay: string) => prisma.volunteerAbsence.create({ data: { organizationId: orgId, volunteerId, fromDay: new Date(fromDay), untilDay: new Date(untilDay) } })

  it("asks for the absence to be acknowledged on an event without dated availability, then logs it", async () => {
    const e = await event()
    const inside = await shift(e.id, "2031-03-11")
    const outside = await shift(e.id, "2031-03-20")
    const lukas = await member()
    const absence = await absent(lukas.id, "2031-03-10", "2031-03-15")

    const missing = await prisma.$transaction(async (tx) => {
      const gate = await readAvailabilityGate(tx, e.id)
      expect(gate.inUse).toBe(false)
      return checkAvailabilityAcks(tx, gate, e.id, lukas.id, [inside.id, outside.id], []).then(() => null, (err: unknown) => err)
    })
    expect(missing).toBeInstanceOf(AvailabilityAckError)
    const items = (missing as AvailabilityAckError).missing
    expect(items).toHaveLength(1)
    expect(outsideAnswer(items)[0]).toMatchObject({ shiftId: inside.id, state: "absent", detail: "Absence déclarée du lundi 10 mars au samedi 15 mars" })
    expect(items[0].key).toBe(`b1|${lukas.id}|${inside.id}|2031-03-11|${absence.id}|2031-03-10|2031-03-15`)

    const reg = await prisma.registration.create({ data: { eventId: e.id, shiftId: inside.id, volunteerId: lukas.id, source: "admin_manual", ...registrationToken.data(generateToken()) } })
    await prisma.$transaction(async (tx) => {
      const gate = await readAvailabilityGate(tx, e.id)
      const given = await checkAvailabilityAcks(tx, gate, e.id, lukas.id, [inside.id], [items[0].key])
      expect(given).toEqual([expect.objectContaining({ kind: "absence", shiftId: inside.id, day: "2031-03-11" })])
      await logAvailabilityAcks(tx, { eventId: e.id, actor: { type: "admin", id: "adm-1" }, via: "manual_add", acks: given, registrationOf: () => reg.id })
    })
    const log = await prisma.eventLog.findFirstOrThrow({ where: { eventId: e.id, action: "registration.absence_acknowledged" } })
    expect(log.entityId).toBe(reg.id)
    expect((log.changes as { absenceAck: { to: unknown } }).absenceAck.to).toEqual({ v: 1, via: "manual_add", absenceId: absence.id, fromDay: "2031-03-10", untilDay: "2031-03-15", day: "2031-03-11" })
  })

  it("makes an acknowledgement stale once the absence's days change", async () => {
    const e = await event()
    const inside = await shift(e.id, "2031-04-08")
    const lukas = await member()
    const absence = await absent(lukas.id, "2031-04-07", "2031-04-09")
    const oldKey = `b1|${lukas.id}|${inside.id}|2031-04-08|${absence.id}|2031-04-07|2031-04-09`
    await prisma.volunteerAbsence.update({ where: { id: absence.id }, data: { untilDay: new Date("2031-04-12") } })
    const out = await prisma.$transaction(async (tx) => checkAvailabilityAcks(tx, await readAvailabilityGate(tx, e.id), e.id, lukas.id, [inside.id], [oldKey]).then(() => null, (err: unknown) => err))
    expect(out).toBeInstanceOf(AvailabilityAckError)
  })

  it("offers a freed spot to the next person when the first in line is absent that day", async () => {
    const e = await event()
    const s = await shift(e.id, "2031-03-12", 1)
    const away = await member()
    const next = await member()
    await absent(away.id, "2031-03-12", "2031-03-12")
    const waiting = (volunteerId: string, position: number) => prisma.registration.create({ data: { eventId: e.id, shiftId: s.id, volunteerId, status: "waiting", waitingPosition: position, source: "public_form", ...registrationToken.data(generateToken()) } })
    const first = await waiting(away.id, 1)
    const second = await waiting(next.id, 2)

    expect(await promoteNextInWaitlist(s.id, undefined, NOW)).toBe(true)
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: first.id } })).status).toBe("waiting")
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: second.id } })).status).toBe("offered")
  })

  it("offers nothing when everyone waiting is absent that day", async () => {
    const e = await event()
    const s = await shift(e.id, "2031-03-13", 1)
    const away = await member()
    await absent(away.id, "2031-03-10", "2031-03-20")
    const only = await prisma.registration.create({ data: { eventId: e.id, shiftId: s.id, volunteerId: away.id, status: "waiting", waitingPosition: 1, source: "public_form", ...registrationToken.data(generateToken()) } })
    expect(await promoteNextInWaitlist(s.id, undefined, NOW)).toBe(false)
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: only.id } })).status).toBe("waiting")
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll } from "vitest"

/**
 * Pages that only count registrations (#1840), against a real Postgres through the
 * organisation-scoped client: the dashboard's figures from counts and sums, the report's
 * returning volunteers from this event's volunteers only, and the public event's places.
 */

import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { loadDashboardStats } from "@/lib/dashboard-stats"
import { loadReturningVolunteerIds } from "@/lib/returning-volunteers"
import { publicEventInclude, toPublicEvent } from "@/lib/public-event"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-counts-${Date.now()}`

describe.skipIf(!url)("count queries on Postgres (#1840)", () => {
  let orgId = ""
  let otherOrgId = ""
  const ev: Record<string, { id: string; kind: string; startDate: Date }> = {}
  const vol: Record<string, string> = {}
  const sh: Record<string, string> = {}

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: tag, slug: tag, timeZone: "Europe/Zurich" } })).id
    otherOrgId = (await prisma.organization.create({ data: { name: `${tag}-other`, slug: `${tag}-other` } })).id
    const event = (slug: string, start: string, publicStatus: string, org = orgId) => prisma.event.create({
      data: { organizationId: org, slug: `${tag}-${slug}`, title: slug, publicStatus, startDate: new Date(start), endDate: new Date(start) },
    })
    ev.past = await event("passee", "2020-05-01", "published")
    ev.now = await event("fete", "2099-06-01", "published")
    ev.draft = await event("brouillon", "2099-07-01", "draft")
    ev.later = await event("plus-tard", "2099-09-01", "published")
    const foreign = await event("ailleurs", "2019-01-01", "published", otherOrgId)
    const shift = (eventId: string, label: string, capacity: number, status = "open") => prisma.shift.create({
      data: { eventId, roleName: "Accueil", label, date: new Date("2099-06-01"), startTime: "08:00", endTime: "10:00", capacity, status },
    })
    sh.past = (await shift(ev.past.id, "Avant", 4)).id
    sh.now = (await shift(ev.now.id, "Bar", 3)).id
    sh.cancelled = (await shift(ev.now.id, "Annulé", 10, "cancelled")).id
    sh.later = (await shift(ev.later.id, "Après", 2)).id
    const foreignShift = (await shift(foreign.id, "Ailleurs", 5)).id
    const volunteer = async (key: string, email: string | null, org = orgId) => {
      vol[key] = (await prisma.volunteer.create({ data: { organizationId: org, firstName: "Léa", lastName: key, email } })).id
    }
    await volunteer("ana", `${tag}-ana@example.org`)
    await volunteer("ben", `${tag}-ben@example.org`)
    await volunteer("cleo", "")
    await volunteer("dan", null)
    await volunteer("eve", `${tag}-eve@example.org`, otherOrgId)
    const reg = (eventId: string, shiftId: string, volunteerId: string, status = "active") => prisma.registration.create({
      data: { eventId, shiftId, volunteerId, status, source: "public_form", ...registrationToken.data(generateToken()) },
    })
    // ana came before (past event) and comes now; ben comes now and later only; cleo waits.
    await reg(ev.past.id, sh.past, vol.ana)
    await reg(ev.now.id, sh.now, vol.ana)
    await reg(ev.now.id, sh.now, vol.ben)
    await reg(ev.now.id, sh.now, vol.cleo, "waiting")
    await reg(ev.now.id, sh.cancelled, vol.dan)
    await reg(ev.later.id, sh.later, vol.ben)
    await reg(foreign.id, foreignShift, vol.eve)
  })

  afterAll(async () => {
    await prisma.event.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } })
    await prisma.volunteer.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } })
    await prisma.organization.deleteMany({ where: { id: { in: [orgId, otherOrgId] } } })
    await prisma.$disconnect()
  })

  it("dashboard: figures from counts and sums, the organisation only", async () => {
    const stats = await loadDashboardStats(getOrgClient(orgId), new Date("2030-01-01"))
    expect(stats).toMatchObject({
      totalEvents: 4,
      publishedEvents: 3,
      upcomingEvents: 2,
      // Live shifts only: 4 + 3 + 2, the cancelled one left out, and its registration too.
      totalCapacity: 9,
      totalRegistered: 4,
      fillRate: 44,
      totalMembers: 4,
      // An empty address counts as none.
      membersWithEmail: 2,
      membersWithoutEmail: 2,
      // ana, ben and dan hold an active registration (dan's on a cancelled shift still counts here, as before).
      totalVolunteers: 3,
    })
    // Events with a live shift, latest first; the draft has none.
    expect(stats.recentEvents.map((e) => e.title)).toEqual(["plus-tard", "fete", "passee"])
    const fete = stats.recentEvents.find((e) => e.title === "fete")!
    expect(fete.shifts).toEqual([{ capacity: 3, registrations: [{ id: expect.any(String) }, { id: expect.any(String) }] }])
  })

  it("report: a volunteer of this event is returning when an earlier event counted them", async () => {
    const returning = await loadReturningVolunteerIds(getOrgClient(orgId), ev.now, [vol.ana, vol.ben, vol.ana])
    // ana was at the past event; ben's other event is later; eve is another organisation's.
    expect([...returning]).toEqual([vol.ana])
    expect(await loadReturningVolunteerIds(getOrgClient(orgId), ev.now, [])).toEqual(new Set())
  })

  it("public event: places counted from ids, an offered place included, the waiting list not", async () => {
    const row = await prisma.event.findFirstOrThrow({ where: { id: ev.now.id }, include: publicEventInclude })
    expect(Object.keys(row.shifts[0].registrations[0])).toEqual(["id"])
    const shift = toPublicEvent(row).shifts.find((s) => s.label === "Bar")!
    // Two active, one waiting: the waiting one holds no place, as before.
    expect(shift).toMatchObject({ registered: 2, spotsLeft: 1, status: "open" })
    // An offered place is held: the shift is full.
    await prisma.registration.updateMany({ where: { shiftId: sh.now, volunteerId: vol.cleo }, data: { status: "offered" } })
    const again = await prisma.event.findFirstOrThrow({ where: { id: ev.now.id }, include: publicEventInclude })
    expect(toPublicEvent(again).shifts.find((s) => s.label === "Bar")).toMatchObject({ registered: 3, spotsLeft: 0, status: "full" })
  })
})

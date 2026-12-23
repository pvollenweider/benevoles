// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest"

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }))
import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"
import { adminCreateSeries } from "@/lib/registration-series-admin"
import { materializeSeries } from "@/lib/registration-series-server"
import { lockSignupShifts, SignupRefusalError } from "@/lib/signup-transaction"
import { publicEventInclude, toPublicEvent } from "@/lib/public-event"
import { loadOpenShiftsContext } from "@/lib/open-shifts-data"

const url = process.env.DATABASE_URL
const tag = `int-window-${Date.now()}`
const TZ = "Europe/Zurich"
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
const inDays = (n: number) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d }
const key = (d: Date) => d.toISOString().slice(0, 10)

describe.skipIf(!url)("rolling opening window (#1922)", () => {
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

  async function setup() {
    const event = await prisma.event.create({
      data: { organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published", startDate: inDays(0), endDate: inDays(60), openWeeksAhead: 2 },
    })
    const days = [7, 14, 21, 28].map(inDays)
    const rule = await prisma.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse", weekdays: [days[0].getUTCDay() || 7], startTime: "17:00", endTime: "20:00", slotMinutes: 180, capacity: 2, fromDate: days[0], untilDate: days[3] },
    })
    const shifts = []
    for (const date of days) {
      shifts.push(await prisma.shift.create({ data: { eventId: event.id, recurrenceId: rule.id, roleName: "Caisse", label: "Caisse", date, startTime: "17:00", endTime: "20:00", capacity: 2 } }))
    }
    const person = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Lukas", lastName: "Meier", email: `${tag}-${n}@example.org` } })
    const origin = await prisma.registration.create({
      data: { eventId: event.id, shiftId: shifts[0].id, volunteerId: person.id, status: "active", source: "admin_manual", ...registrationToken.data(generateToken()) },
    })
    return { event, shifts, person, origin }
  }

  it("keeps later shifts off the public page, refuses them at sign-up and leaves them out of outreach", async () => {
    const { event, shifts } = await setup()
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id }, include: publicEventInclude })
    const pub = toPublicEvent(row, new Date())
    expect(pub.shifts.map((s) => key(s.date))).toEqual([key(shifts[0].date), key(shifts[1].date)])
    expect(pub.rollingWindow).toEqual({ weeks: 2, hiddenFrom: key(shifts[2].date) })
    // The series offer is read from the rule, not from the dates sent: still offered.
    expect(pub.shifts[0].series).not.toBeNull()

    const refused = await prisma.$transaction((tx) => lockSignupShifts(tx, { eventId: event.id, shifts: [shifts[2]], lockIds: [shifts[2].id], shiftShareLink: null, timeZone: TZ })).catch((e) => e)
    expect(refused).toBeInstanceOf(SignupRefusalError)
    expect((refused as SignupRefusalError).refusal.body.error).toMatch(/n'est pas encore ouvert aux inscriptions : il ouvre le /)
    await expect(prisma.$transaction((tx) => lockSignupShifts(tx, { eventId: event.id, shifts: [shifts[1]], lockIds: [shifts[1].id], shiftShareLink: null, timeZone: TZ }))).resolves.toBeTruthy()

    const outreach = await loadOpenShiftsContext(getOrgClient(orgId), event.id)
    expect(outreach?.openShifts.map((s) => s.id)).toEqual([shifts[0].id, shifts[1].id])
    expect(outreach?.beyondWindow).toMatchObject({ count: 2, weeks: 2 })
  })

  it("a series covers later dates: produced once the window reaches them, never logged before", async () => {
    const { event, shifts, person, origin } = await setup()
    const db = getOrgClient(orgId)
    const preview = await adminCreateSeries(db, { eventId: event.id, registrationId: origin.id, untilDay: null, preview: true, timeZone: TZ, now: new Date() })
    expect(preview).toMatchObject({ kind: "preview", preview: { total: 2, mine: 1, free: 1, laterFrom: key(shifts[2].date) } })
    const made = await adminCreateSeries(db, { eventId: event.id, registrationId: origin.id, untilDay: null, preview: false, timeZone: TZ, now: new Date() })
    if (made.kind !== "created") throw new Error(made.kind)
    expect(made.produced.registered).toBe(1)
    expect(await prisma.registrationSeriesDate.count({ where: { seriesId: made.seriesId } })).toBe(2)

    await prisma.event.update({ where: { id: event.id }, data: { openWeeksAhead: 4 } })
    await materializeSeries(made.seriesId, { now: new Date() })
    const held = await prisma.registration.findMany({ where: { volunteerId: person.id, eventId: event.id, status: "active" }, select: { shiftId: true } })
    expect(held.map((r) => r.shiftId).sort()).toEqual(shifts.map((s) => s.id).sort())
  })

  it("refuses an out-of-range window in the database", async () => {
    const { event } = await setup()
    await expect(prisma.event.update({ where: { id: event.id }, data: { openWeeksAhead: 0 } })).rejects.toThrow()
    await expect(prisma.event.update({ where: { id: event.id }, data: { openWeeksAhead: 53 } })).rejects.toThrow()
  })
})

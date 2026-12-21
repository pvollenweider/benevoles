// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest"

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }))
import { prisma } from "@/lib/prisma"
import { POST as publicSignup } from "@/app/api/public/registrations/route"
import { hashToken } from "@/lib/token-hash"
import { confirmSignupConfirmation, expireSignupConfirmations } from "@/lib/signup-confirmation-server"
import { registrationToken } from "@/lib/token-vault"
import { openPayload } from "@/lib/notifications/outbox"
import { generateToken } from "@/lib/utils"
import { moveSeriesWithRule } from "@/lib/registration-series-rule"
import { publicEventInclude, toPublicEvent } from "@/lib/public-event"

/**
 * « Venir chaque mardi » ticked on the public form (#1921), against a real Postgres: kept pending
 * with the request until the address is confirmed, then active with its dates and one recap; ended
 * with a request that expires or is replaced; never in the way of a series the person made from
 * their own link.
 */

const url = process.env.DATABASE_URL
const tag = `int-series-signup-${Date.now()}`
let ipSeq = 0

describe.skipIf(!url)("series asked at the public sign-up (#1921)", () => {
  let orgId = ""
  let n = 0

  beforeAll(async () => {
    orgId = (await prisma.organization.create({
      data: { name: `Asso ${tag}`, slug: tag, timeZone: "Europe/Zurich", publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() },
    })).id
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
      data: {
        organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published",
        startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31"), requireEmailConfirmation: true,
      },
    })
    const rule = await prisma.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse mardi", weekdays: [2], startTime: "17:00", endTime: "20:00", slotMinutes: 180, capacity: 3, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31") },
    })
    const shifts = []
    for (const day of ["2031-03-04", "2031-03-11", "2031-03-18"]) {
      shifts.push(await prisma.shift.create({
        data: { eventId: event.id, recurrenceId: rule.id, roleName: "Caisse", label: "Caisse mardi", date: new Date(`${day}T00:00:00Z`), startTime: "17:00", endTime: "20:00", capacity: 3 },
      }))
    }
    return { event, rule, shifts }
  }

  const signup = (eventId: string, shiftIds: string[], email: string, seriesShiftIds?: string[]) => publicSignup(new Request("http://localhost/api/public/registrations", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `${tag}-ip-${ipSeq++}` },
    body: JSON.stringify({ eventId, shiftIds, firstName: "Claire", lastName: "Martin", email, consent: true, charterAccepted: true, ...(seriesShiftIds ? { seriesShiftIds } : {}) }),
  }))

  /** The request's link is only in the email: the test sets a known one. */
  async function knownToken(email: string, eventId: string) {
    const token = `tok-${generateToken()}`
    const row = await prisma.signupConfirmation.findFirstOrThrow({ where: { eventId, email, confirmedAt: null, cancelledAt: null } })
    await prisma.signupConfirmation.update({ where: { id: row.id }, data: { tokenHash: hashToken(token) } })
    return { token, row }
  }

  it("keeps the series pending, then the click makes it active, produces its dates and tells them once", async () => {
    const { event, shifts } = await setup()
    const email = `${tag}-a@example.org`
    const res = await signup(event.id, [shifts[0].id], email, [shifts[0].id, "not-selected"])
    expect(res.status).toBe(201)
    expect((await res.json()).emailConfirmation).toBe(true)

    const pending = await prisma.registrationSeries.findMany({ where: { eventId: event.id } })
    expect(pending).toHaveLength(1)
    expect(pending[0].status).toBe("pending")
    expect(pending[0].fromDay.toISOString().slice(0, 10)).toBe("2031-03-04")
    // Nothing produced before the address is proven.
    expect(await prisma.registration.count({ where: { eventId: event.id } })).toBe(1)

    const { token, row } = await knownToken(email, event.id)
    expect(pending[0].signupConfirmationId).toBe(row.id)
    const now = new Date()
    const result = await confirmSignupConfirmation(token, now)
    expect(result.ok).toBe(true)

    const series = await prisma.registrationSeries.findUniqueOrThrow({ where: { id: pending[0].id }, include: { dates: { orderBy: { day: "asc" } } } })
    expect(series.status).toBe("active")
    expect(series.leaseUntil).toBeNull()
    expect(series.dates.map((d) => [d.day.toISOString().slice(0, 10), d.outcome])).toEqual([
      ["2031-03-04", "registered"], ["2031-03-11", "registered"], ["2031-03-18", "registered"],
    ])
    // The first date is in the confirmation email; the recap tells the two others, once.
    expect(series.dates.every((d) => d.notifiedAt)).toBe(true)
    const recaps = await prisma.notificationOutbox.findMany({ where: { organizationId: orgId, dedupeKey: { startsWith: `series_recap:${series.id}:` } } })
    expect(recaps).toHaveLength(1)
    expect(await prisma.registration.count({ where: { eventId: event.id, status: "active", seriesId: series.id } })).toBe(3)
  })

  it("stops the pending series when a newer request replaces its request, and an old click activates nothing", async () => {
    const { event, shifts } = await setup()
    const email = `${tag}-b@example.org`
    await signup(event.id, [shifts[0].id], email, [shifts[0].id])
    const { token } = await knownToken(email, event.id)
    await signup(event.id, [shifts[1].id], email)

    const all = await prisma.registrationSeries.findMany({ where: { eventId: event.id } })
    expect(all.map((s) => s.status)).toEqual(["stopped"])
    const old = await confirmSignupConfirmation(token)
    expect(old.ok).toBe(false)
    expect((await prisma.registrationSeries.findFirstOrThrow({ where: { eventId: event.id } })).status).toBe("stopped")
  })

  it("stops the pending series when its request expires", async () => {
    const { event, shifts } = await setup()
    const email = `${tag}-c@example.org`
    await signup(event.id, [shifts[0].id], email, [shifts[0].id])
    const row = await prisma.signupConfirmation.findFirstOrThrow({ where: { eventId: event.id, email } })
    await expireSignupConfirmations(new Date(row.expiresAt.getTime() + 1000))
    expect((await prisma.registrationSeries.findFirstOrThrow({ where: { eventId: event.id } })).status).toBe("stopped")
  })

  it("a pending request never blocks a series made from the person's link, and gives way to it at the click", async () => {
    const { event, rule, shifts } = await setup()
    const email = `${tag}-d@example.org`
    await signup(event.id, [shifts[1].id], email, [shifts[1].id])
    const claire = await prisma.volunteer.findFirstOrThrow({ where: { organizationId: orgId, email } })
    // Meanwhile, from her personal link: an active series of the same rule and slot.
    await prisma.registration.create({ data: { eventId: event.id, shiftId: shifts[0].id, volunteerId: claire.id, status: "active", source: "public_form", ...registrationToken.data(generateToken()) } })
    const mine = await prisma.registrationSeries.create({
      data: { eventId: event.id, volunteerId: claire.id, recurrenceId: rule.id, startTime: "17:00", fromDay: shifts[0].date, status: "active" },
    })

    const { token } = await knownToken(email, event.id)
    expect((await confirmSignupConfirmation(token)).ok).toBe(true)
    const rows = await prisma.registrationSeries.findMany({ where: { eventId: event.id }, orderBy: { createdAt: "asc" } })
    expect(rows.find((r) => r.id === mine.id)!.status).toBe("active")
    expect(rows.filter((r) => r.id !== mine.id).map((r) => r.status)).toEqual(["stopped"])
  })

  it("stores no series without proof and without confirmation by email, and emails a link to confirm it", async () => {
    const { event, shifts } = await setup()
    await prisma.event.update({ where: { id: event.id }, data: { requireEmailConfirmation: false } })
    const res = await signup(event.id, [shifts[0].id], `${tag}-e@example.org`, [shifts[0].id])
    expect(res.status).toBe(201)
    expect((await res.json()).editToken).toBeNull()
    expect(await prisma.registrationSeries.count({ where: { eventId: event.id } })).toBe(0)
    const reg = await prisma.registration.findFirstOrThrow({ where: { eventId: event.id, shiftId: shifts[0].id } })
    const [ask] = await prisma.notificationOutbox.findMany({ where: { organizationId: orgId, dedupeKey: `series_confirm:${reg.id}` } })
    const items = (openPayload(ask?.payload).data as { items: { registrationId: string; editToken: string; until: string }[] }).items
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ registrationId: reg.id, until: "2031-12-31" })
    // The link is the registration's own personal link.
    expect((await prisma.registration.findFirst({ where: registrationToken.where(items[0].editToken), select: { id: true } }))?.id).toBe(reg.id)
  })

  it("asks nothing for the rule's last date, nor when the box was not ticked", async () => {
    const { event, rule, shifts } = await setup()
    await prisma.event.update({ where: { id: event.id }, data: { requireEmailConfirmation: false } })
    await prisma.shiftRecurrence.update({ where: { id: rule.id }, data: { untilDate: shifts[2].date } })
    expect((await signup(event.id, [shifts[2].id], `${tag}-g@example.org`, [shifts[2].id])).status).toBe(201)
    expect((await signup(event.id, [shifts[0].id], `${tag}-h@example.org`, [])).status).toBe(201)
    const regs = await prisma.registration.findMany({ where: { eventId: event.id }, select: { id: true } })
    expect(await prisma.notificationOutbox.count({ where: { dedupeKey: { in: regs.map((r) => `series_confirm:${r.id}`) } } })).toBe(0)
  })

  it("a pending series at the new start never keeps an active one from moving there", async () => {
    const { event, rule, shifts } = await setup()
    const claire = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Claire", lastName: "Favre", email: `${tag}-f@example.org` } })
    const active = await prisma.registrationSeries.create({ data: { eventId: event.id, volunteerId: claire.id, recurrenceId: rule.id, startTime: "17:00", fromDay: shifts[0].date, status: "active" } })
    await prisma.registrationSeries.create({ data: { eventId: event.id, volunteerId: claire.id, recurrenceId: rule.id, startTime: "18:00", fromDay: shifts[0].date, status: "pending" } })
    expect(await prisma.$transaction((tx) => moveSeriesWithRule(tx, { ruleId: rule.id, oldStart: "17:00", newStart: "18:00" }))).toBe(1)
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: active.id } })).startTime).toBe("18:00")
  })

  it("offers the series on each public date but the last, and hides it with a role assigned only", async () => {
    const { event, shifts } = await setup()
    const read = async () => toPublicEvent(await prisma.event.findUniqueOrThrow({ where: { id: event.id }, include: publicEventInclude }), new Date("2031-03-01T00:00:00Z"))
    const pub = await read()
    expect(pub.shifts.map((s) => s.series === null)).toEqual([false, false, true])
    expect(pub.shifts[0].series).toMatchObject({ weekdays: [2], everyWeeks: 1, until: "2031-12-31" })
    // A role the organisation assigns only (#1145): not public, so nothing offered nor revealed.
    await prisma.shift.updateMany({ where: { id: shifts[2].id }, data: { assignedOnly: true } })
    expect((await read()).shifts).toEqual([])
  })
})

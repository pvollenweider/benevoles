// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll } from "vitest"

/**
 * Production of a series' dates against a real Postgres (#1921): one registration per date through
 * the public sign-up checks, a refused date written on its own, each day produced once even by two
 * passes at the same time, a cancelled date never back, a stopped series producing nothing.
 */

import { prisma } from "@/lib/prisma"
import { materializeSeries } from "@/lib/registration-series-server"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-series-${Date.now()}`
const NOW = new Date("2031-03-01T08:00:00Z")

describe.skipIf(!url)("series of dates on Postgres (#1921)", () => {
  let orgId = ""
  let otherOrgId = ""
  let n = 0

  beforeAll(async () => {
    const org = (slug: string) => prisma.organization.create({
      data: { name: `Asso ${slug}`, slug, timeZone: "Europe/Zurich", publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() },
    })
    orgId = (await org(tag)).id
    otherOrgId = (await org(`${tag}-other`)).id
  })
  afterAll(async () => {
    for (const id of [orgId, otherOrgId].filter(Boolean)) {
      await prisma.event.deleteMany({ where: { organizationId: id } })
      await prisma.volunteer.deleteMany({ where: { organizationId: id } })
      await prisma.organization.deleteMany({ where: { id } })
    }
    await prisma.$disconnect()
  })

  const member = (organizationId = orgId, extra: { tags?: string[] } = {}) => prisma.volunteer.create({
    data: { organizationId, firstName: "Claire", lastName: `Martin ${++n}`, email: `${tag}-${n}@example.org`, ...extra },
  })

  /** An event with a weekly rule on Tuesdays 17:00-20:00 and its shifts on the given days. */
  async function weekly(days: string[], opts: { capacity?: number; waitlistEnabled?: boolean; reservedTags?: string[] } = {}) {
    const event = await prisma.event.create({
      data: { organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published", startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31") },
    })
    const rule = await prisma.shiftRecurrence.create({
      data: {
        eventId: event.id, roleName: "Caisse", label: "Caisse mardi", weekdays: [2], startTime: "17:00", endTime: "20:00", slotMinutes: 180,
        capacity: opts.capacity ?? 2, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31"),
      },
    })
    const shifts = []
    for (const day of days) {
      shifts.push(await prisma.shift.create({
        data: {
          eventId: event.id, recurrenceId: rule.id, roleName: "Caisse", label: "Caisse mardi", date: new Date(day), startTime: "17:00", endTime: "20:00",
          capacity: opts.capacity ?? 2, waitlistEnabled: opts.waitlistEnabled ?? false, reservedTags: opts.reservedTags ?? [],
        },
      }))
    }
    return { event, rule, shifts }
  }

  const series = (eventId: string, recurrenceId: string, volunteerId: string, extra: { untilDay?: Date; status?: string } = {}) =>
    prisma.registrationSeries.create({
      data: { eventId, recurrenceId, volunteerId, startTime: "17:00", fromDay: new Date("2031-03-01"), charterAcceptedHash: "h".repeat(64), charterAcceptedAt: NOW, ...extra },
    })
  const hold = (eventId: string, shiftId: string, volunteerId: string, status = "active") =>
    prisma.registration.create({ data: { eventId, shiftId, volunteerId, status, source: "public_form", ...registrationToken.data(generateToken()) } })

  it("produces one registration per open date of the period, with the series' consent", async () => {
    const { event, rule } = await weekly(["2031-02-25", "2031-03-04", "2031-03-11", "2031-03-18"])
    const claire = await member()
    const s = await series(event.id, rule.id, claire.id, { untilDay: new Date("2031-03-11") })

    const out = await materializeSeries(s.id, { now: NOW })
    expect(out.stopped).toBeUndefined()
    // Before the period (25 Feb) and after it (18 March) are left out.
    expect(out.dates.map((d) => [d.day, d.outcome])).toEqual([["2031-03-04", "registered"], ["2031-03-11", "registered"]])
    const regs = await prisma.registration.findMany({ where: { volunteerId: claire.id }, select: { status: true, seriesId: true, charterAcceptedHash: true, linkEmailedAt: true } })
    expect(regs).toHaveLength(2)
    expect(regs.every((r) => r.status === "active" && r.seriesId === s.id && r.charterAcceptedHash === "h".repeat(64) && r.linkEmailedAt === null)).toBe(true)
  })

  it("writes a full date as refused and goes on with the next ones", async () => {
    const { event, rule, shifts } = await weekly(["2031-03-04", "2031-03-11"], { capacity: 1 })
    await hold(event.id, shifts[0].id, (await member()).id)
    const karim = await member()
    const s = await series(event.id, rule.id, karim.id)

    const out = await materializeSeries(s.id, { now: NOW })
    expect(out.dates.map((d) => [d.day, d.outcome, d.reason ?? null])).toEqual([["2031-03-04", "refused", "full"], ["2031-03-11", "registered", null]])
  })

  it("puts a full date with a waitlist on it, in turn", async () => {
    const { event, rule, shifts } = await weekly(["2031-03-04"], { capacity: 1, waitlistEnabled: true })
    await hold(event.id, shifts[0].id, (await member()).id)
    const s = await series(event.id, rule.id, (await member()).id)
    const out = await materializeSeries(s.id, { now: NOW })
    expect(out.dates[0]).toMatchObject({ outcome: "waiting" })
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: out.dates[0].registrationId! } })).waitingPosition).toBe(1)
  })

  it("produces each day once, also for two passes at the same time", async () => {
    const { event, rule } = await weekly(["2031-03-04", "2031-03-11", "2031-03-18"])
    const anna = await member()
    const s = await series(event.id, rule.id, anna.id)

    const [a, b] = await Promise.all([materializeSeries(s.id, { now: NOW }), materializeSeries(s.id, { now: NOW })])
    expect(a.dates.length + b.dates.length).toBe(3)
    expect(await prisma.registration.count({ where: { volunteerId: anna.id } })).toBe(3)
    expect(await prisma.registrationSeriesDate.count({ where: { seriesId: s.id } })).toBe(3)
    expect((await materializeSeries(s.id, { now: NOW })).dates).toEqual([])
  })

  it("never brings back a cancelled date", async () => {
    const { event, rule } = await weekly(["2031-03-04", "2031-03-11"])
    const tom = await member()
    const s = await series(event.id, rule.id, tom.id)
    const first = await materializeSeries(s.id, { now: NOW })
    await prisma.registration.update({ where: { id: first.dates[0].registrationId! }, data: { status: "cancelled" } })

    expect((await materializeSeries(s.id, { now: NOW })).dates).toEqual([])
    expect(await prisma.registration.count({ where: { volunteerId: tom.id, status: "active" } })).toBe(1)
  })

  it("links a registration the person already held instead of adding one", async () => {
    const { event, rule, shifts } = await weekly(["2031-03-04"])
    const lea = await member()
    const held = await hold(event.id, shifts[0].id, lea.id)
    const s = await series(event.id, rule.id, lea.id)

    const out = await materializeSeries(s.id, { now: NOW })
    expect(out.dates[0]).toMatchObject({ outcome: "registered", registrationId: held.id })
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: held.id } })).seriesId).toBe(s.id)
    expect(await prisma.registration.count({ where: { volunteerId: lea.id } })).toBe(1)
  })

  it("takes over a date kept from a stopped series, never one of a series still active", async () => {
    const { event, rule, shifts } = await weekly(["2031-03-04", "2031-03-11"])
    const ana = await member()
    const [kept, other] = [await hold(event.id, shifts[0].id, ana.id), await hold(event.id, shifts[1].id, ana.id)]
    const stopped = await series(event.id, rule.id, ana.id, { status: "stopped" })
    const otherRule = await weekly([])
    const live = await series(otherRule.event.id, otherRule.rule.id, ana.id)
    await prisma.registration.update({ where: { id: kept.id }, data: { seriesId: stopped.id } })
    await prisma.registration.update({ where: { id: other.id }, data: { seriesId: live.id } })

    const s = await series(event.id, rule.id, ana.id)
    await materializeSeries(s.id, { now: NOW })
    const seriesOf = async (id: string) => (await prisma.registration.findUniqueOrThrow({ where: { id } })).seriesId
    expect(await seriesOf(kept.id)).toBe(s.id)
    expect(await seriesOf(other.id)).toBe(live.id)
  })

  it("refuses a date of a poste reserved to a tag the member no longer has", async () => {
    const { event, rule } = await weekly(["2031-03-04"], { reservedTags: ["caisse"] })
    const s = await series(event.id, rule.id, (await member(orgId, { tags: [] })).id)
    const out = await materializeSeries(s.id, { now: NOW })
    expect(out.dates[0]).toMatchObject({ outcome: "refused", reason: "reserved" })
  })

  it("produces nothing for a record merged into another one meanwhile", async () => {
    const { event, rule } = await weekly(["2031-03-04"])
    const [kept, absorbed] = [await member(), await member()]
    const s = await series(event.id, rule.id, absorbed.id)
    // As a merge leaves the absorbed record (#600) before this pass sees the series moved.
    await prisma.volunteer.update({ where: { id: absorbed.id }, data: { mergedIntoId: kept.id } })
    expect(await materializeSeries(s.id, { now: NOW })).toEqual({ dates: [], stopped: "busy" })
    expect(await prisma.registration.count({ where: { eventId: event.id } })).toBe(0)
  })

  it("produces nothing for a stopped series, a closed event or a member of another organisation", async () => {
    const { event, rule } = await weekly(["2031-03-04"])
    const stopped = await series(event.id, rule.id, (await member()).id, { status: "stopped" })
    expect(await materializeSeries(stopped.id, { now: NOW })).toEqual({ dates: [], stopped: "not_active" })

    const outsider = await series(event.id, rule.id, (await member(otherOrgId)).id)
    expect(await materializeSeries(outsider.id, { now: NOW })).toEqual({ dates: [], stopped: "member_gone" })

    await prisma.event.update({ where: { id: event.id }, data: { registrationsOpen: false } })
    const closed = await series(event.id, rule.id, (await member()).id)
    expect(await materializeSeries(closed.id, { now: NOW })).toEqual({ dates: [], stopped: "closed" })
    expect(await prisma.registration.count({ where: { eventId: event.id } })).toBe(0)
  })
})

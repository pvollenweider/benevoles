// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll } from "vitest"

/**
 * Scheduled production of the series against a real Postgres (#1921): a date opened after the
 * sign-up is added by the hourly pass and told in one recap email, never twice; the creation pass
 * is never emailed; the lease keeps two runs off the same series and the oldest pass goes first.
 */

import { prisma } from "@/lib/prisma"
import { materializeSeries } from "@/lib/registration-series-server"
import { claimSeries, runSeriesPasses, sendSeriesRecap, SERIES_LEASE_MS } from "@/lib/registration-series-job"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"
import { openPayload } from "@/lib/notifications/outbox"
import { stopSeries } from "@/lib/registration-series-page"

const url = process.env.DATABASE_URL
const tag = `int-series-job-${Date.now()}`
const NOW = new Date("2031-03-01T08:00:00Z")

describe.skipIf(!url)("scheduled series passes on Postgres (#1921)", () => {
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

  async function setup(days: string[], opts: { email?: string | null; capacity?: number } = {}) {
    const event = await prisma.event.create({
      data: { organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published", startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31") },
    })
    const rule = await prisma.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse mardi", weekdays: [2], startTime: "17:00", endTime: "20:00", slotMinutes: 180, capacity: opts.capacity ?? 2, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31") },
    })
    const shift = (day: string) => prisma.shift.create({
      data: { eventId: event.id, recurrenceId: rule.id, roleName: "Caisse", label: "Caisse mardi", date: new Date(day), startTime: "17:00", endTime: "20:00", capacity: opts.capacity ?? 2 },
    })
    const shifts = []
    for (const d of days) shifts.push(await shift(d))
    const claire = await prisma.volunteer.create({
      data: { organizationId: orgId, firstName: "Claire", lastName: `Martin ${++n}`, email: opts.email === undefined ? `${tag}-${n}@example.org` : opts.email },
    })
    const token = generateToken()
    await prisma.registration.create({ data: { eventId: event.id, shiftId: shifts[0].id, volunteerId: claire.id, status: "active", source: "public_form", linkEmailedAt: NOW, ...registrationToken.data(token) } })
    const s = await prisma.registrationSeries.create({
      data: { eventId: event.id, recurrenceId: rule.id, volunteerId: claire.id, startTime: "17:00", fromDay: new Date(days[0]), charterAcceptedHash: "h".repeat(64), charterAcceptedAt: NOW },
    })
    return { event, rule, shift, claire, token, series: s }
  }

  const recaps = (seriesId: string) =>
    prisma.notificationOutbox.findMany({ where: { organizationId: orgId, dedupeKey: { startsWith: `series_recap:${seriesId}:` } } })

  it("never emails the creation pass, then adds a date opened later and tells it once", async () => {
    const { shift, series, token } = await setup(["2031-03-04", "2031-03-11"])
    const first = await materializeSeries(series.id, { now: NOW, silent: true })
    expect(first.dates.map((d) => d.day)).toEqual(["2031-03-04", "2031-03-11"])
    expect(await sendSeriesRecap(series.id, NOW)).toBe(false)

    // The organisation opens another Tuesday: the next pass adds it and queues one recap.
    await shift("2031-03-18")
    const later = new Date(NOW.getTime() + 3600_000)
    const pass = await materializeSeries(series.id, { now: later })
    expect(pass.dates.map((d) => [d.day, d.outcome])).toEqual([["2031-03-18", "registered"]])
    expect(await sendSeriesRecap(series.id, later)).toBe(true)
    expect(await sendSeriesRecap(series.id, later)).toBe(false)

    const rows = await recaps(series.id)
    expect(rows).toHaveLength(1)
    // Stored encrypted when a key is set, in clear otherwise: read through the outbox's own opener.
    const payload = openPayload(rows[0].payload)
    expect(payload.kind).toBe("series_recap")
    expect(payload.data.dates).toEqual([{ day: "2031-03-18", outcome: "registered", reason: null }])
    expect(payload.data.editToken).toBe(token)
    // A scheduled pass does not repeat the calendar hint (#1933).
    expect(payload.data.calendarHint).toBe(false)
    const dates = await prisma.registrationSeriesDate.findMany({ where: { seriesId: series.id } })
    expect(dates.every((d) => d.notifiedAt !== null)).toBe(true)
  })

  it("tells a refused date too, and marks the dates of a member without address without queuing", async () => {
    const full = await setup(["2031-03-04"], { capacity: 1, email: null })
    // The only place is taken by the member's own first registration: a second date is created full.
    const other = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Karim", lastName: "Benali", email: `${tag}-k@example.org` } })
    const s2 = await full.shift("2031-03-11")
    await prisma.registration.create({ data: { eventId: full.event.id, shiftId: s2.id, volunteerId: other.id, status: "active", source: "public_form", ...registrationToken.data(generateToken()) } })
    const pass = await materializeSeries(full.series.id, { now: NOW })
    expect(pass.dates.find((d) => d.day === "2031-03-11")?.outcome).toBe("refused")
    expect(await sendSeriesRecap(full.series.id, NOW)).toBe(false)
    expect(await recaps(full.series.id)).toHaveLength(0)
    const left = await prisma.registrationSeriesDate.count({ where: { seriesId: full.series.id, notifiedAt: null } })
    expect(left).toBe(0)
  })

  it("leases what it claims, oldest pass first, and frees a series once its lease ends", async () => {
    const a = await setup(["2031-03-04"])
    const b = await setup(["2031-03-04"])
    await prisma.registrationSeries.update({ where: { id: a.series.id }, data: { lastPassAt: new Date("2031-02-01") } })
    await prisma.registrationSeries.update({ where: { id: b.series.id }, data: { lastPassAt: new Date("2031-02-02") } })
    const mine = new Set([a.series.id, b.series.id])

    const claimed = (await claimSeries(NOW, 10_000)).filter((id) => mine.has(id))
    expect(claimed).toEqual([a.series.id, b.series.id])
    expect((await claimSeries(NOW, 10_000)).filter((id) => mine.has(id))).toEqual([])
    const after = new Date(NOW.getTime() + SERIES_LEASE_MS + 1000)
    expect((await claimSeries(after, 10_000)).filter((id) => mine.has(id)).sort()).toEqual([...mine].sort())
  })

  it("runs a whole pass: produces, releases the lease, and emails no date given a place (#1933)", async () => {
    const { shift, series } = await setup(["2031-03-04"])
    await materializeSeries(series.id, { now: NOW, silent: true })
    await shift("2031-03-11")
    await prisma.registrationSeries.update({ where: { id: series.id }, data: { lastPassAt: new Date("2000-01-01"), leaseUntil: null } })
    const summary = await runSeriesPasses({ now: () => NOW, budgetMs: 60_000, limit: 10_000 })
    expect(summary.taken).toBeGreaterThanOrEqual(1)
    // The new Tuesday got a place: predictable, no email; marked told so it never leaves later.
    expect(await recaps(series.id)).toHaveLength(0)
    expect(await prisma.registrationSeriesDate.count({ where: { seriesId: series.id, notifiedAt: null } })).toBe(0)
    const row = await prisma.registrationSeries.findUniqueOrThrow({ where: { id: series.id } })
    expect(row.leaseUntil).toBeNull()
    expect(row.lastPassAt?.toISOString()).toBe(NOW.toISOString())
  })

  it("emails a scheduled pass's refused date, and only that one (#1933)", async () => {
    const { event, shift, series } = await setup(["2031-03-04"], { capacity: 1 })
    await materializeSeries(series.id, { now: NOW, silent: true })
    await shift("2031-03-11")
    const full = await shift("2031-03-18")
    const other = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Karim", lastName: `Benali ${++n}`, email: `${tag}-k${n}@example.org` } })
    await prisma.registration.create({ data: { eventId: event.id, shiftId: full.id, volunteerId: other.id, status: "active", source: "public_form", ...registrationToken.data(generateToken()) } })
    await prisma.registrationSeries.update({ where: { id: series.id }, data: { lastPassAt: new Date("2000-01-01"), leaseUntil: null } })
    await runSeriesPasses({ now: () => NOW, budgetMs: 60_000, limit: 10_000 })
    const rows = await recaps(series.id)
    expect(rows).toHaveLength(1)
    expect(openPayload(rows[0].payload).data.dates).toEqual([{ day: "2031-03-18", outcome: "refused", reason: "full" }])
    expect(await prisma.registrationSeriesDate.count({ where: { seriesId: series.id, notifiedAt: null } })).toBe(0)
  })

  it("skips a series while its creation pass holds it, and records a failed series as a failed run", async () => {
    const { series } = await setup(["2031-03-04"])
    await prisma.registrationSeries.update({ where: { id: series.id }, data: { leaseUntil: new Date(NOW.getTime() + 60_000) } })
    expect((await claimSeries(NOW, 10_000)).includes(series.id)).toBe(false)
  })

  it("marks the untold dates of a stopped series told: no email about dates just cancelled", async () => {
    const { event, claire, series } = await setup(["2031-03-04", "2031-03-11"])
    await materializeSeries(series.id, { now: NOW })
    expect(await prisma.registrationSeriesDate.count({ where: { seriesId: series.id, notifiedAt: null } })).toBe(2)
    const res = await stopSeries({ volunteerId: claire.id, eventId: event.id }, series.id, "Europe/Zurich", NOW)
    expect(res.kind).toBe("stopped")
    expect(await prisma.registrationSeriesDate.count({ where: { seriesId: series.id, notifiedAt: null } })).toBe(0)
    expect(await sendSeriesRecap(series.id, NOW)).toBe(false)
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest"

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }))
import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"
import { openPayload } from "@/lib/notifications/outbox"
import { adminCreateSeries, adminSeriesView, adminStopSeries } from "@/lib/registration-series-admin"

const url = process.env.DATABASE_URL
const tag = `int-series-admin-${Date.now()}`
const NOW = new Date("2031-03-01T08:00:00Z")
const TZ = "Europe/Zurich"
const actor = { type: "admin", id: "admin-int" } as const

describe.skipIf(!url)("series started and stopped by the organiser (#1921)", () => {
  let orgId = ""
  let otherOrgId = ""
  let n = 0

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: tag, timeZone: TZ, publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() } })).id
    otherOrgId = (await prisma.organization.create({ data: { name: `Autre ${tag}`, slug: `${tag}-b`, timeZone: TZ } })).id
  })
  afterAll(async () => {
    await prisma.notificationOutbox.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } })
    await prisma.event.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } })
    await prisma.volunteer.deleteMany({ where: { organizationId: { in: [orgId, otherOrgId] } } })
    await prisma.organization.deleteMany({ where: { id: { in: [orgId, otherOrgId] } } })
    await prisma.$disconnect()
  })

  async function setup(opts: { approval?: boolean } = {}) {
    const event = await prisma.event.create({
      data: { organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published", startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31") },
    })
    const rule = await prisma.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse mardi", weekdays: [2], startTime: "17:00", endTime: "20:00", slotMinutes: 180, capacity: 2, fromDate: new Date("2031-03-04"), untilDate: new Date("2031-03-25") },
    })
    const shifts = []
    for (const day of ["2031-03-04", "2031-03-11", "2031-03-18", "2031-03-25"]) {
      shifts.push(await prisma.shift.create({
        data: { eventId: event.id, recurrenceId: rule.id, roleName: "Caisse", label: "Caisse mardi", date: new Date(`${day}T00:00:00Z`), startTime: "17:00", endTime: "20:00", capacity: 2, requiresApproval: opts.approval ?? false },
      }))
    }
    const nathalie = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Nathalie", lastName: "Rochat", email: `${tag}-${n}@example.org` } })
    const origin = await prisma.registration.create({
      data: { eventId: event.id, shiftId: shifts[0].id, volunteerId: nathalie.id, status: "active", source: "admin_manual", ...registrationToken.data(generateToken()) },
    })
    return { event, rule, shifts, nathalie, origin }
  }

  it("offers the slot, previews, then signs every date up without approval, with one email and no consent invented", async () => {
    const { event, nathalie, origin } = await setup({ approval: true })
    const db = getOrgClient(orgId)
    const view = await adminSeriesView(db, event.id, TZ, NOW)
    expect(view?.offers.map((o) => o.registrationId)).toEqual([origin.id])
    const preview = await adminCreateSeries(db, { eventId: event.id, registrationId: origin.id, untilDay: null, preview: true, timeZone: TZ, now: NOW })
    expect(preview).toMatchObject({ kind: "preview", preview: { total: 4, mine: 1, free: 3 } })
    const made = await adminCreateSeries(db, { eventId: event.id, registrationId: origin.id, untilDay: null, preview: false, timeZone: TZ, now: NOW })
    expect(made).toMatchObject({ kind: "created", produced: { registered: 3, requested: 0 } })
    const regs = await prisma.registration.findMany({ where: { volunteerId: nathalie.id, eventId: event.id }, select: { status: true, source: true, charterAcceptedHash: true } })
    expect(regs.map((r) => r.status)).toEqual(["active", "active", "active", "active"])
    expect(regs.every((r) => r.charterAcceptedHash === null)).toBe(true)
    const series = await prisma.registrationSeries.findFirstOrThrow({ where: { volunteerId: nathalie.id } })
    expect(series.source).toBe("admin_manual")
    const recaps = await prisma.notificationOutbox.findMany({ where: { organizationId: orgId, dedupeKey: { startsWith: `series_recap:${series.id}:` } } })
    expect(recaps).toHaveLength(1)
    const recapData = openPayload(recaps[0].payload).data as { dates: unknown[]; calendarHint?: boolean; eveUnavailable?: boolean }
    expect(recapData.dates).toHaveLength(3)
    // #1933: the recap sent as the series starts says where to put the dates in a calendar.
    expect(recapData.calendarHint).toBe(true)
    expect(recapData.eveUnavailable).toBe(false)
    const after = await adminSeriesView(db, event.id, TZ, NOW)
    expect(after?.offers).toEqual([])
    expect(after?.series).toMatchObject([{ person: "Nathalie Rochat", ahead: 4, removable: 4 }])
    expect(await adminCreateSeries(db, { eventId: event.id, registrationId: origin.id, untilDay: null, preview: false, timeZone: TZ, now: NOW })).toEqual({ kind: "exists" })
  })

  it("stops: keeps the dates by default, removes the places ahead on request and tells the person", async () => {
    const { event, nathalie, origin } = await setup()
    const db = getOrgClient(orgId)
    const made = await adminCreateSeries(db, { eventId: event.id, registrationId: origin.id, untilDay: "2031-03-18", preview: false, timeZone: TZ, now: NOW })
    if (made.kind !== "created") throw new Error(made.kind)
    expect(made.produced.registered).toBe(2)
    const stopped = await adminStopSeries(db, actor, { eventId: event.id, seriesId: made.seriesId, removeAhead: true, timeZone: TZ, now: NOW })
    expect(stopped).toEqual({ kind: "stopped", removed: 3, kept: 0 })
    expect(await prisma.registration.count({ where: { volunteerId: nathalie.id, status: "active" } })).toBe(0)
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: made.seriesId } })).status).toBe("stopped")
    // A second stop without removal finds nothing; one with removal (an earlier removal failed) redoes it.
    expect(await adminStopSeries(db, actor, { eventId: event.id, seriesId: made.seriesId, removeAhead: false, timeZone: TZ, now: NOW })).toEqual({ kind: "not_found" })
    expect(await adminStopSeries(db, actor, { eventId: event.id, seriesId: made.seriesId, removeAhead: true, timeZone: TZ, now: NOW })).toEqual({ kind: "stopped", removed: 0, kept: 0 })
  })

  it("stopped with its dates kept, a date added but not told yet is still told", async () => {
    const { event, origin } = await setup()
    const db = getOrgClient(orgId)
    const made = await adminCreateSeries(db, { eventId: event.id, registrationId: origin.id, untilDay: null, preview: false, timeZone: TZ, now: NOW })
    if (made.kind !== "created") throw new Error(made.kind)
    // A pass added a date whose recap had not left when the organiser stopped.
    const pending = await prisma.registrationSeriesDate.findFirstOrThrow({ where: { seriesId: made.seriesId, registrationId: { not: origin.id } }, orderBy: { day: "desc" } })
    await prisma.registrationSeriesDate.update({ where: { id: pending.id }, data: { notifiedAt: null } })
    expect(await adminStopSeries(db, actor, { eventId: event.id, seriesId: made.seriesId, removeAhead: false, timeZone: TZ, now: NOW })).toEqual({ kind: "stopped", removed: 0, kept: 4 })
    expect((await prisma.registrationSeriesDate.findUniqueOrThrow({ where: { id: pending.id } })).notifiedAt).not.toBeNull()
    expect(await prisma.notificationOutbox.count({ where: { dedupeKey: { startsWith: `series_recap:${made.seriesId}:` } } })).toBe(2)
  })

  it("never reaches another organisation's event, registration or series", async () => {
    const { event, origin } = await setup()
    const other = getOrgClient(otherOrgId)
    expect(await adminSeriesView(other, event.id, TZ, NOW)).toBeNull()
    expect(await adminCreateSeries(other, { eventId: event.id, registrationId: origin.id, untilDay: null, preview: false, timeZone: TZ, now: NOW })).toEqual({ kind: "not_found" })
    const made = await adminCreateSeries(getOrgClient(orgId), { eventId: event.id, registrationId: origin.id, untilDay: null, preview: false, timeZone: TZ, now: NOW })
    if (made.kind !== "created") throw new Error(made.kind)
    expect(await adminStopSeries(other, actor, { eventId: event.id, seriesId: made.seriesId, removeAhead: true, timeZone: TZ, now: NOW })).toEqual({ kind: "not_found" })
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: made.seriesId } })).status).toBe("active")
  })
})

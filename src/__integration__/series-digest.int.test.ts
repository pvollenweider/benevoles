// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll } from "vitest"

/**
 * Monthly digest of the series against a real Postgres (#1933, lot 4b): from the 25th, one email
 * per person, event and month, listing the dates the series hold and those still to open; never
 * twice, not for a person who did not choose it, not for an empty month, and one for several
 * series of the same event.
 */

import { prisma } from "@/lib/prisma"
import { materializeSeries } from "@/lib/registration-series-server"
import { dueDigestGroups, runSeriesDigests, sendSeriesDigest } from "@/lib/series-digest-job"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"
import { openPayload } from "@/lib/notifications/outbox"

const url = process.env.DATABASE_URL
const tag = `int-series-digest-${Date.now()}`
// 26 February 2031, 09:00 in Zurich: the March digest is due.
const NOW = new Date("2031-02-26T08:00:00Z")

describe.skipIf(!url)("monthly digest of the series on Postgres (#1933)", () => {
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

  /** An event with a Tuesday rule (and its shifts), a member with a series from the first day. */
  async function setup(days: string[], opts: { mode?: string | null; eventDefault?: string; email?: string | null } = {}) {
    const event = await prisma.event.create({
      data: {
        organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published", startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31"),
        seriesReminderDefault: opts.eventDefault ?? "none",
      },
    })
    const rule = await prisma.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse mardi", weekdays: [2], startTime: "17:00", endTime: "20:00", slotMinutes: 180, capacity: 2, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31") },
    })
    for (const d of days) {
      await prisma.shift.create({ data: { eventId: event.id, recurrenceId: rule.id, roleName: "Caisse", label: "Caisse mardi", date: new Date(d), startTime: "17:00", endTime: "20:00", capacity: 2 } })
    }
    const person = await prisma.volunteer.create({
      data: { organizationId: orgId, firstName: "Nathalie", lastName: `Girard ${++n}`, email: opts.email === undefined ? `${tag}-${n}@example.org` : opts.email },
    })
    const token = generateToken()
    const first = await prisma.shift.findFirstOrThrow({ where: { eventId: event.id }, orderBy: { date: "asc" } })
    await prisma.registration.create({ data: { eventId: event.id, shiftId: first.id, volunteerId: person.id, status: "active", source: "public_form", linkEmailedAt: NOW, ...registrationToken.data(token) } })
    const series = await prisma.registrationSeries.create({
      data: { eventId: event.id, recurrenceId: rule.id, volunteerId: person.id, startTime: "17:00", fromDay: new Date(days[0]), reminderMode: opts.mode === undefined ? "monthly" : opts.mode },
    })
    await materializeSeries(series.id, { now: NOW, silent: true })
    return { event, rule, person, token, series }
  }

  const digests = (eventId: string) =>
    prisma.notificationOutbox.findMany({ where: { organizationId: orgId, dedupeKey: { startsWith: `series_digest:${eventId}:` } } })

  const groupOf = (s: { event: { id: string }; person: { id: string } }) => ({ eventId: s.event.id, volunteerId: s.person.id, month: "2031-03" })

  it("sends one digest for next month's dates, with the person's link, never twice", async () => {
    const s = await setup(["2031-02-25", "2031-03-04", "2031-03-11", "2031-04-01"])
    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("sent")
    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("done")

    const rows = await digests(s.event.id)
    expect(rows).toHaveLength(1)
    const payload = openPayload(rows[0].payload)
    expect(payload.kind).toBe("series_digest")
    expect(payload.data.month).toBe("2031-03")
    expect(payload.data.editToken).toBe(s.token)
    // February and April stay out; the March Tuesdays are places.
    expect(payload.data.sections).toEqual([{ title: "Chaque mardi · Caisse", series: { pattern: { weekdays: [2], everyWeeks: 1, monthWeeks: [] }, roleName: "Caisse" }, hours: "17:00–20:00", lines: [
      { day: "2031-03-04", state: "place" },
      { day: "2031-03-11", state: "place" },
    ] }])
    const row = await prisma.registrationSeries.findUniqueOrThrow({ where: { id: s.series.id } })
    expect(row.digestMonth).toBe("2031-03")
  })

  it("lists the dates not produced yet apart, as dates to come", async () => {
    // As beyond a rolling window (#1922): the rule's 18 and 25 March exist, the series has not
    // produced them yet. (The window itself is read on the real clock by the sign-up locks, so a
    // test set in 2031 creates the shifts after the pass instead.)
    const s = await setup(["2031-03-04", "2031-03-11"])
    for (const d of ["2031-03-18", "2031-03-25"]) {
      await prisma.shift.create({ data: { eventId: s.event.id, recurrenceId: s.rule.id, roleName: "Caisse", label: "Caisse mardi", date: new Date(d), startTime: "17:00", endTime: "20:00", capacity: 2 } })
    }
    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("sent")
    const payload = openPayload((await digests(s.event.id))[0].payload)
    expect(payload.data.sections[0].lines).toEqual([
      { day: "2031-03-04", state: "place" },
      { day: "2031-03-11", state: "place" },
      { day: "2031-03-18", state: "expected" },
      { day: "2031-03-25", state: "expected" },
    ])
  })

  it("follows the event's default when the person chose nothing, and her own choice over it", async () => {
    const byDefault = await setup(["2031-03-04"], { mode: null, eventDefault: "monthly" })
    const optedOut = await setup(["2031-03-04"], { mode: "eve", eventDefault: "monthly" })
    const notChosen = await setup(["2031-03-04"], { mode: null, eventDefault: "none" })
    const due = await dueDigestGroups(NOW, 10_000)
    const keys = new Set(due.map((g) => `${g.eventId}:${g.volunteerId}`))
    expect(keys.has(`${byDefault.event.id}:${byDefault.person.id}`)).toBe(true)
    expect(keys.has(`${optedOut.event.id}:${optedOut.person.id}`)).toBe(false)
    expect(keys.has(`${notChosen.event.id}:${notChosen.person.id}`)).toBe(false)
  })

  it("skips an event whose automatic reminders are off, without marking its series, until they come back", async () => {
    const s = await setup(["2031-03-04"])
    await prisma.event.update({ where: { id: s.event.id }, data: { remindersEnabled: false } })
    const due = await dueDigestGroups(NOW, 10_000)
    expect(due.some((g) => g.eventId === s.event.id)).toBe(false)
    // Switched off between the scan and the send: nothing queued, nothing marked.
    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("done")
    expect(await digests(s.event.id)).toHaveLength(0)
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: s.series.id } })).digestMonth).toBeNull()
    await prisma.event.update({ where: { id: s.event.id }, data: { remindersEnabled: true } })
    expect((await dueDigestGroups(NOW, 10_000)).some((g) => g.eventId === s.event.id)).toBe(true)
    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("sent")
  })

  it("sends nothing for a month without dates, or to a member without address, and marks both", async () => {
    const empty = await setup(["2031-02-25", "2031-04-01"])
    expect(await sendSeriesDigest(groupOf(empty), NOW)).toBe("empty")
    const noAddress = await setup(["2031-03-04"], { email: null })
    expect(await sendSeriesDigest(groupOf(noAddress), NOW)).toBe("empty")
    expect(await digests(empty.event.id)).toHaveLength(0)
    expect(await digests(noAddress.event.id)).toHaveLength(0)
    for (const s of [empty, noAddress]) {
      expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: s.series.id } })).digestMonth).toBe("2031-03")
    }
  })

  it("puts two series of the same event in one digest, and a series added later gets no second one", async () => {
    const s = await setup(["2031-03-04", "2031-03-11"])
    const thursday = await prisma.shiftRecurrence.create({
      data: { eventId: s.event.id, roleName: "Tri", label: "Tri jeudi", weekdays: [4], startTime: "09:00", endTime: "11:00", slotMinutes: 120, capacity: 2, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31") },
    })
    await prisma.shift.create({ data: { eventId: s.event.id, recurrenceId: thursday.id, roleName: "Tri", label: "Tri jeudi", date: new Date("2031-03-06"), startTime: "09:00", endTime: "11:00", capacity: 2 } })
    const second = await prisma.registrationSeries.create({
      data: { eventId: s.event.id, recurrenceId: thursday.id, volunteerId: s.person.id, startTime: "09:00", fromDay: new Date("2031-03-06"), reminderMode: "monthly" },
    })
    await materializeSeries(second.id, { now: NOW, silent: true })

    const summary = await runSeriesDigests({ now: () => NOW, budgetMs: 60_000, limit: 10_000 })
    expect(summary.failed).toBe(0)
    const rows = await digests(s.event.id)
    expect(rows).toHaveLength(1)
    expect(openPayload(rows[0].payload).data.sections.map((x: { title: string }) => x.title)).toEqual(["Chaque mardi · Caisse", "Chaque jeudi · Tri"])

    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("done")
    expect(await digests(s.event.id)).toHaveLength(1)
  })

  it("sends its own digest to a series switched to monthly after the first one left, for its dates alone", async () => {
    const s = await setup(["2031-03-04", "2031-03-11"])
    const friday = await prisma.shiftRecurrence.create({
      data: { eventId: s.event.id, roleName: "Accueil", label: "Accueil vendredi", weekdays: [5], startTime: "14:00", endTime: "16:00", slotMinutes: 120, capacity: 2, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31") },
    })
    await prisma.shift.create({ data: { eventId: s.event.id, recurrenceId: friday.id, roleName: "Accueil", label: "Accueil vendredi", date: new Date("2031-03-07"), startTime: "14:00", endTime: "16:00", capacity: 2 } })
    const eve = await prisma.registrationSeries.create({
      data: { eventId: s.event.id, recurrenceId: friday.id, volunteerId: s.person.id, startTime: "14:00", fromDay: new Date("2031-03-07"), reminderMode: "eve" },
    })
    await materializeSeries(eve.id, { now: NOW, silent: true })
    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("sent")
    // The « eve » series was not in it, and is not marked: switching it later still brings its digest.
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: eve.id } })).digestMonth).toBeNull()
    await prisma.registrationSeries.update({ where: { id: eve.id }, data: { reminderMode: "monthly" } })
    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("sent")
    const rows = await digests(s.event.id)
    expect(rows).toHaveLength(2)
    const titles = rows.map((r) => openPayload(r.payload).data.sections.map((x: { title: string }) => x.title)).sort()
    expect(titles).toEqual([["Chaque mardi · Caisse"], ["Chaque vendredi · Accueil"]])
    expect(await sendSeriesDigest(groupOf(s), NOW)).toBe("done")
  })

  it("leaves out an organisation whose zone has not reached the 25th yet", async () => {
    const zurich = await setup(["2031-03-04"])
    const hawaiiOrg = await prisma.organization.create({
      data: { name: `Asso ${tag} HI`, slug: `${tag}-hi`, timeZone: "Pacific/Honolulu", publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() },
    })
    const event = await prisma.event.create({
      data: { organizationId: hawaiiOrg.id, slug: `${tag}-hi-e`, title: "Épicerie", publicStatus: "published", startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31") },
    })
    const rule = await prisma.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse mardi", weekdays: [2], startTime: "17:00", endTime: "20:00", slotMinutes: 180, capacity: 2, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31") },
    })
    const person = await prisma.volunteer.create({ data: { organizationId: hawaiiOrg.id, firstName: "Keoni", lastName: "Kahale", email: `${tag}-hi@example.org` } })
    await prisma.registrationSeries.create({ data: { eventId: event.id, recurrenceId: rule.id, volunteerId: person.id, startTime: "17:00", fromDay: new Date("2031-03-04"), reminderMode: "monthly" } })
    try {
      // 25 February 08:00 UTC: 09:00 in Zurich (due), 22:00 on the 24th in Honolulu (not yet).
      const keys = new Set((await dueDigestGroups(new Date("2031-02-25T08:00:00Z"), 10_000)).map((g) => `${g.eventId}:${g.volunteerId}`))
      expect(keys.has(`${zurich.event.id}:${zurich.person.id}`)).toBe(true)
      expect(keys.has(`${event.id}:${person.id}`)).toBe(false)
    } finally {
      await prisma.event.deleteMany({ where: { organizationId: hawaiiOrg.id } })
      await prisma.volunteer.deleteMany({ where: { organizationId: hawaiiOrg.id } })
      await prisma.organization.deleteMany({ where: { id: hawaiiOrg.id } })
    }
  })

  it("finds nothing due before the 25th", async () => {
    await setup(["2031-03-04"])
    expect(await dueDigestGroups(new Date("2031-02-20T08:00:00Z"), 10_000)).toEqual([])
  })
})

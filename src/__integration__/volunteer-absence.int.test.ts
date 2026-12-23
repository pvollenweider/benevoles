// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll } from "vitest"

/**
 * Long absences against a real Postgres (#1923, lot 5a): declaring one cancels the person's live
 * registrations of every event of the organisation on its days, keeps a date past its deadline,
 * leaves other organisations alone; series production skips its days without logging them, and
 * produces them again once the absence ends.
 */

import { prisma } from "@/lib/prisma"
import { materializeSeries } from "@/lib/registration-series-server"
import { endAbsence, saveAbsence, currentAbsences, previewAbsence } from "@/lib/volunteer-absence-server"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"
import { openPayload } from "@/lib/notifications/outbox"

const url = process.env.DATABASE_URL
const tag = `int-absence-${Date.now()}`
const NOW = new Date("2031-03-01T08:00:00Z")
const TZ = "Europe/Zurich"

describe.skipIf(!url)("long absences on Postgres (#1923)", () => {
  let orgId = ""
  let otherOrgId = ""
  let n = 0

  beforeAll(async () => {
    const org = (slug: string) => prisma.organization.create({
      data: { name: `Asso ${slug}`, slug, timeZone: TZ, publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() },
    })
    orgId = (await org(tag)).id
    otherOrgId = (await org(`${tag}-other`)).id
  })
  afterAll(async () => {
    for (const id of [orgId, otherOrgId]) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: id } })
      await prisma.orgLog.deleteMany({ where: { organizationId: id } })
      await prisma.event.deleteMany({ where: { organizationId: id } })
      await prisma.volunteer.deleteMany({ where: { organizationId: id } })
      await prisma.organization.deleteMany({ where: { id } })
    }
    await prisma.$disconnect()
  })

  async function event(organizationId: string, title: string, deadlineDays: number | null = null) {
    return prisma.event.create({
      data: { organizationId, slug: `${tag}-e${++n}`, title, publicStatus: "published", startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31"), cancelDeadlineDays: deadlineDays },
    })
  }
  async function shift(eventId: string, day: string, recurrenceId: string | null = null) {
    return prisma.shift.create({ data: { eventId, recurrenceId, roleName: "Caisse", label: "Caisse", date: new Date(day), startTime: "17:00", endTime: "20:00", capacity: 2 } })
  }
  async function member(organizationId: string) {
    return prisma.volunteer.create({ data: { organizationId, firstName: "Marie", lastName: `Dubois ${++n}`, email: `${tag}-${n}@example.org` } })
  }
  async function register(eventId: string, shiftId: string, volunteerId: string, status = "active", seriesId: string | null = null) {
    return prisma.registration.create({ data: { eventId, shiftId, volunteerId, status, seriesId, source: "public_form", ...registrationToken.data(generateToken()) } })
  }
  const statusOf = async (id: string) => (await prisma.registration.findUniqueOrThrow({ where: { id }, select: { status: true } })).status

  it("cancels the person's live places of every event on the absence's days, and only those", async () => {
    const marie = await member(orgId)
    const grocery = await event(orgId, "Épicerie")
    const bar = await event(orgId, "Bar du vendredi")
    const before = await register(grocery.id, (await shift(grocery.id, "2031-03-04")).id, marie.id)
    const inGrocery = await register(grocery.id, (await shift(grocery.id, "2031-03-11")).id, marie.id)
    const waiting = await register(grocery.id, (await shift(grocery.id, "2031-03-18")).id, marie.id, "waiting")
    const inBar = await register(bar.id, (await shift(bar.id, "2031-03-14")).id, marie.id)
    const after = await register(bar.id, (await shift(bar.id, "2031-04-16")).id, marie.id)

    const out = await saveAbsence({ owner: { volunteerId: marie.id, organizationId: orgId }, raw: { fromDay: "2031-03-10", untilDay: "2031-04-15" }, actor: { type: "volunteer" }, timeZone: TZ, now: NOW })
    expect(out).toMatchObject({ kind: "saved", cancelled: 3, kept: [], absence: { fromDay: "2031-03-10", untilDay: "2031-04-15", createdByType: "volunteer" } })
    expect(await statusOf(inGrocery.id)).toBe("cancelled")
    expect(await statusOf(waiting.id)).toBe("cancelled")
    expect(await statusOf(inBar.id)).toBe("cancelled")
    expect(await statusOf(before.id)).toBe("active")
    expect(await statusOf(after.id)).toBe("active")
    // One grouped confirmation per event for the person, as for withdrawals one by one.
    const mails = await prisma.notificationOutbox.findMany({ where: { organizationId: orgId, dedupeKey: { startsWith: "registration_withdrawn:", contains: marie.id } }, select: { dedupeKey: true } })
    expect(new Set(mails.map((m) => m.dedupeKey!.split(":")[1]))).toEqual(new Set([grocery.id, bar.id]))
  })

  it("keeps a date past its cancellation deadline and says so", async () => {
    const marie = await member(orgId)
    const strict = await event(orgId, "Distribution", 7)
    const soon = await register(strict.id, (await shift(strict.id, "2031-03-05")).id, marie.id)
    const later = await register(strict.id, (await shift(strict.id, "2031-03-26")).id, marie.id)
    const out = await saveAbsence({ owner: { volunteerId: marie.id, organizationId: orgId }, raw: { fromDay: "2031-03-02", untilDay: "2031-03-31" }, actor: { type: "volunteer" }, timeZone: TZ, now: NOW })
    expect(out).toMatchObject({ kind: "saved", cancelled: 1, kept: [{ registrationId: soon.id, day: "2031-03-05", eventTitle: "Distribution" }], cancelledIds: [later.id] })
    expect(await statusOf(soon.id)).toBe("active")
    expect(await statusOf(later.id)).toBe("cancelled")
  })

  it("refuses a past start, an overlap, and a member of another organisation", async () => {
    const marie = await member(orgId)
    const owner = { volunteerId: marie.id, organizationId: orgId }
    const save = (fromDay: string, untilDay: string, absenceId?: string) => saveAbsence({ owner, raw: { fromDay, untilDay }, absenceId, actor: { type: "volunteer" }, timeZone: TZ, now: NOW })
    expect(await save("2031-02-28", "2031-03-10")).toEqual({ kind: "invalid", error: "past" })
    const first = await save("2031-03-10", "2031-03-20")
    expect(first.kind).toBe("saved")
    expect(await save("2031-03-20", "2031-03-25")).toEqual({ kind: "invalid", error: "overlap" })
    // Changing the absence itself is no overlap with itself.
    if (first.kind !== "saved") throw new Error("not saved")
    expect((await save("2031-03-10", "2031-03-25", first.absence.id)).kind).toBe("saved")
    // The link of one organisation never reaches a member of another.
    const stranger = await member(otherOrgId)
    expect(await saveAbsence({ owner: { volunteerId: stranger.id, organizationId: orgId }, raw: { fromDay: "2031-03-10", untilDay: "2031-03-20" }, actor: { type: "volunteer" }, timeZone: TZ, now: NOW })).toEqual({ kind: "not_found" })
    expect(await endAbsence({ volunteerId: marie.id, organizationId: otherOrgId }, first.absence.id, TZ, NOW)).toBe(false)
    expect(await currentAbsences(owner, TZ, NOW)).toHaveLength(1)
  })

  it("skips the absence's days in series production, without logging them, and produces them once it ends", async () => {
    const marie = await member(orgId)
    const grocery = await event(orgId, "Épicerie")
    const rule = await prisma.shiftRecurrence.create({
      data: { eventId: grocery.id, roleName: "Caisse", label: "Caisse", weekdays: [2], startTime: "17:00", endTime: "20:00", slotMinutes: 180, capacity: 2, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31") },
    })
    for (const d of ["2031-03-04", "2031-03-11", "2031-03-18", "2031-03-25"]) await shift(grocery.id, d, rule.id)
    const series = await prisma.registrationSeries.create({
      data: { eventId: grocery.id, recurrenceId: rule.id, volunteerId: marie.id, startTime: "17:00", fromDay: new Date("2031-03-04") },
    })
    const owner = { volunteerId: marie.id, organizationId: orgId }
    const saved = await saveAbsence({ owner, raw: { fromDay: "2031-03-10", untilDay: "2031-03-20" }, actor: { type: "volunteer" }, timeZone: TZ, now: NOW })
    if (saved.kind !== "saved") throw new Error("not saved")

    const pass = await materializeSeries(series.id, { now: NOW, silent: true })
    expect(pass.dates.map((d) => d.day)).toEqual(["2031-03-04", "2031-03-25"])
    const logged = await prisma.registrationSeriesDate.findMany({ where: { seriesId: series.id }, select: { day: true } })
    expect(logged.map((d) => d.day.toISOString().slice(0, 10)).sort()).toEqual(["2031-03-04", "2031-03-25"])

    // Ended before it starts: deleted, and the next pass produces the two Tuesdays.
    expect(await endAbsence(owner, saved.absence.id, TZ, NOW)).toBe(true)
    expect(await currentAbsences(owner, TZ, NOW)).toEqual([])
    const again = await materializeSeries(series.id, { now: NOW, silent: true })
    expect(again.dates.map((d) => d.day)).toEqual(["2031-03-11", "2031-03-18"])
  })

  it("ends a started absence yesterday rather than deleting its past days", async () => {
    const marie = await member(orgId)
    const owner = { volunteerId: marie.id, organizationId: orgId }
    const saved = await saveAbsence({ owner, raw: { fromDay: "2031-03-01", untilDay: "2031-03-31" }, actor: { type: "volunteer" }, timeZone: TZ, now: NOW })
    if (saved.kind !== "saved") throw new Error("not saved")
    const later = new Date("2031-03-10T08:00:00Z")
    // A started absence keeps its first day when its end moves.
    const moved = await saveAbsence({ owner, raw: { fromDay: "2031-03-10", untilDay: "2031-03-20" }, absenceId: saved.absence.id, actor: { type: "volunteer" }, timeZone: TZ, now: later })
    expect(moved).toMatchObject({ kind: "saved", absence: { fromDay: "2031-03-01", untilDay: "2031-03-20" } })
    expect(await endAbsence(owner, saved.absence.id, TZ, later)).toBe(true)
    const row = await prisma.volunteerAbsence.findUniqueOrThrow({ where: { id: saved.absence.id } })
    expect(row.untilDay.toISOString().slice(0, 10)).toBe("2031-03-09")
    expect(await currentAbsences(owner, TZ, later)).toEqual([])
  })

  // Lot 5c: the organisation records the absence for the person.
  it("previews then records for the person: same rules, logged as the organiser's, one email instead of the per-event ones", async () => {
    const marie = await member(orgId)
    const owner = { volunteerId: marie.id, organizationId: orgId }
    const grocery = await event(orgId, "Épicerie")
    const strict = await event(orgId, "Distribution", 7)
    const goes = await register(grocery.id, (await shift(grocery.id, "2031-03-11")).id, marie.id)
    const stays = await register(strict.id, (await shift(strict.id, "2031-03-05")).id, marie.id)
    const raw = { fromDay: "2031-03-02", untilDay: "2031-03-31" }

    const preview = await previewAbsence({ owner, raw, timeZone: TZ, now: NOW })
    expect(preview).toMatchObject({
      kind: "preview", range: raw,
      cancel: [{ registrationId: goes.id, day: "2031-03-11", eventTitle: "Épicerie", roleName: "Caisse", startTime: "17:00", endTime: "20:00" }],
      keep: [{ registrationId: stays.id, day: "2031-03-05", eventTitle: "Distribution" }],
    })
    // The preview writes nothing.
    expect(await currentAbsences(owner, TZ, NOW)).toEqual([])
    expect(await statusOf(goes.id)).toBe("active")

    const out = await saveAbsence({ owner, raw, actor: { type: "admin", id: "admin-int-1" }, timeZone: TZ, now: NOW })
    expect(out).toMatchObject({ kind: "saved", cancelled: 1, cancelledIds: [goes.id], absence: { createdByType: "admin" }, emailQueued: true, keptLines: [{ registrationId: stays.id }] })
    expect(await statusOf(goes.id)).toBe("cancelled")
    expect(await statusOf(stays.id)).toBe("active")
    const row = await prisma.volunteerAbsence.findFirstOrThrow({ where: owner, select: { createdById: true } })
    expect(row.createdById).toBe("admin-int-1")

    // The withdrawal is the organiser's in the event log; no per-event confirmation to the person,
    // one absence email listing what went and what stays.
    const log = await prisma.eventLog.findFirstOrThrow({ where: { entityId: goes.id, action: "registration.cancelled" }, select: { actorType: true, actorId: true } })
    expect(log).toEqual({ actorType: "admin", actorId: "admin-int-1" })
    const confirmations = await prisma.notificationOutbox.count({ where: { organizationId: orgId, dedupeKey: { startsWith: "registration_withdrawn:", contains: marie.id } } })
    expect(confirmations).toBe(0)
    const mails = await prisma.notificationOutbox.findMany({ where: { organizationId: orgId, dedupeKey: { startsWith: `absence_recorded:${marie.id}:` } }, select: { payload: true } })
    expect(mails).toHaveLength(1)
    // Opened as the queue does: CI stores payloads encrypted (TOKEN_ENCRYPTION_KEY).
    expect(openPayload(mails[0].payload).data).toMatchObject({
      fromDay: "2031-03-02", untilDay: "2031-03-31", changed: false,
      cancelled: [{ day: "2031-03-11", eventTitle: "Épicerie" }],
      kept: [{ day: "2031-03-05", eventTitle: "Distribution" }],
    })
    expect(typeof (openPayload(mails[0].payload).data as { orgToken?: unknown }).orgToken).toBe("string")

    // Chronology facts: recorded by the organiser, then ended by the person.
    const absenceId = out.kind === "saved" ? out.absence.id : ""
    expect(await endAbsence(owner, absenceId, TZ, NOW)).toBe(true)
    const facts = await prisma.orgLog.findMany({ where: { organizationId: orgId, entityId: marie.id }, orderBy: { createdAt: "asc" }, select: { action: true, actorType: true, actorId: true, changes: true } })
    expect(facts).toEqual([
      { action: "member.absence_recorded", actorType: "admin", actorId: "admin-int-1", changes: { fromDay: { from: null, to: "2031-03-02" }, untilDay: { from: null, to: "2031-03-31" } } },
      { action: "member.absence_deleted", actorType: "volunteer", actorId: marie.id, changes: { fromDay: { from: "2031-03-02", to: null }, untilDay: { from: "2031-03-31", to: null } } },
    ])
  })

  it("previews nothing for a member of another organisation", async () => {
    const stranger = await member(otherOrgId)
    expect(await previewAbsence({ owner: { volunteerId: stranger.id, organizationId: orgId }, raw: { fromDay: "2031-03-10", untilDay: "2031-03-20" }, timeZone: TZ, now: NOW })).toEqual({ kind: "not_found" })
  })
})

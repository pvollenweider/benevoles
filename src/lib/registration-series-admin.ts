// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "@/lib/prisma"
import type { OrgScopedPrisma } from "@/lib/prisma-org"
import { LIVE_STATUSES, isUniqueViolation } from "@/lib/registration-capacity"
import { registrationState } from "@/lib/registration-window"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { orgTimeZone } from "@/lib/time-zone"
import { dayKey } from "@/lib/registration-series"
import { materializeSeries } from "@/lib/registration-series-server"
import { sendSeriesRecap } from "@/lib/registration-series-job"
import { SERIES_LEASE_MS } from "@/lib/registration-series-lease"
import { previewSeries, seriesOrigin, seriesUntilDay } from "@/lib/registration-series-page"
import { cancelRegistrations, REMOVABLE_STATUSES } from "@/lib/admin-registration-actions"
import type { LogActor } from "@/lib/event-log"
import type { PreviewCounts, SeriesPattern } from "@/lib/registration-series-copy"
import { personLabels } from "@/lib/registration-series-admin-copy"

/**
 * The series of an event for its organisers (#1921): who holds a usual slot, who could, and the two
 * actions on them. The organiser starts a series from a date the person already holds (added by
 * hand or not), as the person would from their page: the dates go through the same checks, one by
 * one, except the sign-up approval (#484), which an organiser's own addition never needs. No
 * consent to the charter is invented: the dates carry none, as any registration added by hand.
 * The person gets one email listing the dates. Every read goes through the organisation's client:
 * another organisation's event, registration or series is unknown here. Server only.
 */

/** Offers listed at most: beyond that the organiser goes through the list of registrations. */
export const ADMIN_SERIES_OFFERS_MAX = 300

const RULE = { id: true, eventId: true, weekdays: true, everyWeeks: true, monthWeeks: true, untilDate: true, roleName: true, endTime: true } as const

export type AdminSeriesItem = {
  id: string
  person: string
  pattern: SeriesPattern
  roleName: string
  startTime: string
  endTime: string
  untilDay: string
  /** Live dates still ahead, and those of them « Retirer » can remove (places, not waitlist or requests). */
  ahead: number
  removable: number
}

export type AdminSeriesOffer = {
  registrationId: string
  person: string
  pattern: SeriesPattern
  roleName: string
  startTime: string
  endTime: string
  firstDay: string
  ruleUntil: string
}

export type AdminSeriesView = { closed: boolean; series: AdminSeriesItem[]; offers: AdminSeriesOffer[]; offersCapped: boolean }



/** The event's time zone, or null when the event is not this organisation's. */
export async function adminEventTimeZone(db: OrgScopedPrisma, eventId: string): Promise<string | null> {
  const event = await db.event.findFirst({ where: { id: eventId }, select: { organization: { select: { timeZone: true } } } })
  return event ? orgTimeZone(event.organization) : null
}

/** Null when the event is not this organisation's or has no repeated slot: the page shows nothing. */
export async function adminSeriesView(db: OrgScopedPrisma, eventId: string, timeZone: string, now: Date): Promise<AdminSeriesView | null> {
  const event = await db.event.findFirst({
    where: { id: eventId },
    select: { id: true, publicStatus: true, registrationsOpen: true, registrationOpensAt: true, registrationClosesAt: true, _count: { select: { shiftRecurrences: true } } },
  })
  if (!event || event._count.shiftRecurrences === 0) return null

  const rows = await db.registrationSeries.findMany({
    where: { eventId, status: "active", recurrence: { eventId } },
    select: {
      id: true, recurrenceId: true, startTime: true, untilDay: true, volunteerId: true,
      volunteer: { select: { firstName: true, lastName: true, email: true } },
      recurrence: { select: RULE },
      registrations: { where: { status: { in: [...LIVE_STATUSES] } }, select: { status: true, shift: { select: { date: true, startTime: true, endTime: true } } } },
    },
    orderBy: [{ volunteer: { lastName: "asc" } }, { volunteer: { firstName: "asc" } }, { createdAt: "asc" }],
  })
  const closed = !registrationState(event, now).open
  // The dates people hold of a repeated slot: the offers, read only while sign-ups are open.
  const held = closed ? [] : await db.registration.findMany({
    where: { eventId, status: { in: [...LIVE_STATUSES] }, shift: { recurrence: { eventId } }, volunteer: { erasedAt: null } },
    select: {
      id: true, volunteerId: true,
      volunteer: { select: { firstName: true, lastName: true, email: true } },
      shift: { select: { date: true, startTime: true, endTime: true, roleName: true, recurrence: { select: RULE } } },
    },
    orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }],
  })
  // One label per person over both lists: the same person reads the same everywhere.
  const names = personLabels([...rows, ...held])
  const series: AdminSeriesItem[] = []
  for (const r of rows) {
    const rule = r.recurrence
    if (!rule) continue
    const ahead = r.registrations.filter((g) => shiftStartsAt(g.shift, timeZone).getTime() > now.getTime())
    series.push({
      id: r.id,
      person: names.get(r.volunteerId)!,
      pattern: { weekdays: rule.weekdays, everyWeeks: rule.everyWeeks, monthWeeks: rule.monthWeeks },
      roleName: rule.roleName,
      startTime: r.startTime,
      endTime: ahead[0]?.shift.endTime ?? rule.endTime,
      untilDay: dayKey(r.untilDay ?? rule.untilDate),
      ahead: ahead.length,
      removable: ahead.filter((g) => (REMOVABLE_STATUSES as readonly string[]).includes(g.status)).length,
    })
  }

  const offers: AdminSeriesOffer[] = []
  let offersCapped = false
  if (!closed) {
    const followed = new Set(rows.map((r) => `${r.volunteerId}|${r.recurrenceId}|${r.startTime}`))
    for (const r of held) {
      const rule = r.shift.recurrence!
      const key = `${r.volunteerId}|${rule.id}|${r.shift.startTime}`
      if (followed.has(key)) continue
      if (shiftStartsAt(r.shift, timeZone).getTime() <= now.getTime()) continue
      // Nothing left to follow after this date: the rule ends with it.
      if (dayKey(r.shift.date) >= dayKey(rule.untilDate)) continue
      followed.add(key)
      if (offers.length >= ADMIN_SERIES_OFFERS_MAX) { offersCapped = true; continue }
      offers.push({
        registrationId: r.id,
        person: names.get(r.volunteerId)!,
        pattern: { weekdays: rule.weekdays, everyWeeks: rule.everyWeeks, monthWeeks: rule.monthWeeks },
        roleName: r.shift.roleName,
        startTime: r.shift.startTime,
        endTime: r.shift.endTime,
        firstDay: dayKey(r.shift.date),
        ruleUntil: dayKey(rule.untilDate),
      })
    }
    offers.sort((a, b) => a.person.localeCompare(b.person, "fr") || a.firstDay.localeCompare(b.firstDay))
  }
  return { closed, series, offers, offersCapped }
}

export type AdminCreateResult =
  | { kind: "not_found" }
  | { kind: "invalid_end" }
  | { kind: "preview"; preview: PreviewCounts }
  | { kind: "exists" }
  /** `produced`: the dates added besides the one it starts from. */
  | { kind: "created"; seriesId: string; produced: { registered: number; waiting: number; requested: number; refused: number }; closed: boolean }

/**
 * Previews, then starts, the series of the slot of a registration of this event. The registration
 * is read through the organisation's client first: the series functions below then only see ids it
 * owns. Dates produced now are emailed at once, in one recap with the personal link.
 */
export async function adminCreateSeries(db: OrgScopedPrisma, input: {
  eventId: string; registrationId: string; untilDay: string | null; preview: boolean; timeZone: string; now: Date
}): Promise<AdminCreateResult> {
  const { eventId, now } = input
  const reg = await db.registration.findFirst({
    where: { id: input.registrationId, eventId, status: { in: [...LIVE_STATUSES] } },
    select: { id: true, volunteerId: true },
  })
  if (!reg) return { kind: "not_found" }
  const who = { volunteerId: reg.volunteerId, eventId }
  const origin = await seriesOrigin(who, reg.id)
  if (!origin) return { kind: "not_found" }
  const untilDay = seriesUntilDay(input.untilDay, origin)
  if (untilDay === "invalid") return { kind: "invalid_end" }
  if (input.preview) return { kind: "preview", preview: await previewSeries(who, origin, untilDay, input.timeZone, now) }

  let seriesId: string
  try {
    ({ id: seriesId } = await prisma.registrationSeries.create({
      data: {
        eventId, volunteerId: reg.volunteerId, recurrenceId: origin.rule.id, startTime: origin.shift.startTime,
        fromDay: origin.shift.date, untilDay, status: "active", source: "admin_manual",
        // Leased while this request produces and tells the dates: the hourly pass leaves them.
        lastPassAt: now, leaseUntil: new Date(now.getTime() + SERIES_LEASE_MS),
      },
      select: { id: true },
    }))
  } catch (e) {
    if (isUniqueViolation(e)) return { kind: "exists" }
    throw e
  }
  const result = await materializeSeries(seriesId, { now })
  // The date it starts from is the person's already, and was told when it was made: not again.
  await prisma.registrationSeriesDate.updateMany({ where: { seriesId, registrationId: reg.id, notifiedAt: null }, data: { notifiedAt: now } })
  await sendSeriesRecap(seriesId, now, { first: true })
  await prisma.registrationSeries.updateMany({ where: { id: seriesId }, data: { leaseUntil: null } })
  const produced = { registered: 0, waiting: 0, requested: 0, refused: 0 }
  for (const d of result.dates) if (d.registrationId !== reg.id) produced[d.outcome]++
  return { kind: "created", seriesId, produced, closed: result.stopped === "closed" }
}

export type AdminStopResult = { kind: "not_found" } | { kind: "stopped"; removed: number; kept: number }

/**
 * Stops a series of this event: no date is added any more. With `removeAhead`, its places still
 * ahead are removed as « Retirer de leur créneau » does (the person told by email, the waitlist
 * offered the spot); a waitlist entry or a request stays, counted in `kept`.
 */
export async function adminStopSeries(db: OrgScopedPrisma, actor: LogActor, input: {
  eventId: string; seriesId: string; removeAhead: boolean; timeZone: string; now: Date
}): Promise<AdminStopResult> {
  const { eventId, seriesId, now } = input
  const owned = await db.registrationSeries.findFirst({ where: { id: seriesId, eventId }, select: { id: true, status: true } })
  if (!owned) return { kind: "not_found" }
  // Already stopped: only a removal left undone by an earlier stop (it failed after the stop
  // committed) is done again; a plain second stop finds nothing to do.
  if (owned.status !== "active" && !input.removeAhead) return { kind: "not_found" }
  await prisma.$transaction(async (tx) => {
    // The lock every production pass takes last: no date is produced after this commit.
    const [row] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "RegistrationSeries" WHERE id = ${seriesId} AND "eventId" = ${eventId} AND status = 'active' FOR UPDATE`
    if (!row) return
    await tx.registrationSeries.update({ where: { id: seriesId }, data: { status: "stopped", stoppedAt: now } })
    // Dates logged but not told yet: removed now, their removal email says it; no recap about them.
    if (input.removeAhead) await tx.registrationSeriesDate.updateMany({ where: { seriesId, notifiedAt: null }, data: { notifiedAt: now } })
  })
  // Kept: dates a pass added but did not tell yet are the person's; their recap leaves now.
  if (!input.removeAhead) await sendSeriesRecap(seriesId, now)

  const ahead = (await db.registration.findMany({
    where: { seriesId, eventId, status: { in: [...LIVE_STATUSES] } },
    select: { id: true, eventId: true, shiftId: true, status: true, shift: { select: { date: true, startTime: true, endTime: true } } },
  })).filter((r) => shiftStartsAt(r.shift, input.timeZone).getTime() > now.getTime())
  if (!input.removeAhead) return { kind: "stopped", removed: 0, kept: ahead.length }
  const targets = ahead.filter((r) => (REMOVABLE_STATUSES as readonly string[]).includes(r.status))
  const removed = targets.length > 0 ? (await cancelRegistrations(db, actor, targets)).length : 0
  return { kind: "stopped", removed, kept: ahead.length - removed }
}

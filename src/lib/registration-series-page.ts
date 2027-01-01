// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { localDay } from "@/lib/day-of"
import { effectiveSeriesReminderMode, eveReminderUnavailable, type SeriesReminderChoice } from "@/lib/series-reminders"
import { prisma } from "@/lib/prisma"
import { LIVE_STATUSES, isUniqueViolation } from "@/lib/registration-capacity"
import { placementCounts, type PlacementCountsDb } from "@/lib/signup-placement-counts"
import { openHorizonDay, registrationState } from "@/lib/registration-window"
import { selfCancelState, shiftStartsAt, type CancelDeadlineSetting } from "@/lib/cancel-deadline"
import { withdrawRegistration } from "@/lib/volunteer-withdraw-server"
import { planVolunteerWithdraw } from "@/lib/volunteer-withdraw"
import { materializeSeries, type MaterializeResult } from "@/lib/registration-series-server"
import { SERIES_LEASE_MS } from "@/lib/registration-series-lease"
import { dayKey, seriesCandidates } from "@/lib/registration-series"
import type { PageSeries, PreviewCounts, SeriesOffer } from "@/lib/registration-series-copy"
import { compareCodeUnits } from "@/lib/sort-order"
import { parseNotificationSettings } from "@/lib/notification-settings"

/**
 * The series of dates on the personal page « Mes inscriptions » (#1921): what the page shows and
 * offers, the preview before confirming, the sign-up and the stop. The personal link proves the
 * person (#285): every function takes the volunteer and the event the link resolved to, and checks
 * that the registration, the rule and the series belong to both. Server only.
 */

type Who = { volunteerId: string; eventId: string }

const RULE_SELECT = { id: true, eventId: true, weekdays: true, everyWeeks: true, monthWeeks: true, untilDate: true } as const

/** The registration a series starts from: the person's, live, on a shift of one of the event's rules. */
export async function seriesOrigin(who: Who, registrationId: string) {
  const reg = await prisma.registration.findFirst({
    where: { id: registrationId, volunteerId: who.volunteerId, eventId: who.eventId, status: { in: [...LIVE_STATUSES] } },
    select: {
      id: true, charterAcceptedHash: true, charterAcceptedAt: true,
      shift: { select: { id: true, date: true, startTime: true, endTime: true, roleName: true, recurrence: { select: RULE_SELECT } } },
    },
  })
  const rule = reg?.shift.recurrence
  if (!reg || !rule || rule.eventId !== who.eventId) return null
  return { reg, shift: reg.shift, rule }
}
export type SeriesOrigin = NonNullable<Awaited<ReturnType<typeof seriesOrigin>>>

/** The rule's open shifts at the origin's slot, from its day, inside the chosen end. */
async function candidatesFrom(origin: SeriesOrigin, untilDay: Date | null, timeZone: string, now: Date) {
  const shifts = await prisma.shift.findMany({
    where: { eventId: origin.rule.eventId, recurrenceId: origin.rule.id, startTime: origin.shift.startTime, status: "open" },
    select: { id: true, date: true, startTime: true, status: true, capacity: true, waitlistEnabled: true },
  })
  return seriesCandidates({
    shifts, startTime: origin.shift.startTime, fromDay: origin.shift.date, untilDay, loggedDays: [],
    startsAt: (s) => shiftStartsAt(s, timeZone), now,
  })
}

/** An end chosen by the person: a calendar day from the origin's day to the rule's end, or none. */
export function seriesUntilDay(raw: string | null | undefined, origin: SeriesOrigin): Date | null | "invalid" {
  if (!raw) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "invalid"
  const day = new Date(`${raw}T00:00:00Z`)
  if (Number.isNaN(day.getTime())) return "invalid"
  if (dayKey(day) < dayKey(origin.shift.date) || dayKey(day) > dayKey(origin.rule.untilDate)) return "invalid"
  return day
}

/** What the dates already open hold for this person, before confirming. Writes nothing. */
export async function previewSeries(who: Who, origin: SeriesOrigin, untilDay: Date | null, timeZone: string, now: Date): Promise<PreviewCounts> {
  const all = await candidatesFrom(origin, untilDay, timeZone, now)
  // The rolling window (#1922): only the open dates are counted; the later ones are announced by
  // their first day, since nothing says yet how they will turn out.
  const event = await prisma.event.findUnique({ where: { id: origin.rule.eventId }, select: { openWeeksAhead: true } })
  const horizon = openHorizonDay(now, event?.openWeeksAhead, timeZone)
  const candidates = horizon === null ? all : all.filter((s) => dayKey(s.date) <= horizon)
  const laterFrom = horizon === null ? null : all.map((s) => dayKey(s.date)).filter((d) => d > horizon).sort(compareCodeUnits)[0] ?? null
  const ids = candidates.map((s) => s.id)
  const mine = new Set((await prisma.registration.findMany({
    where: { volunteerId: who.volunteerId, shiftId: { in: ids }, status: { in: [...LIVE_STATUSES] } },
    select: { shiftId: true },
  })).map((r) => r.shiftId))
  const { occupiedByShift } = await placementCounts(prisma as unknown as PlacementCountsDb, ids, {})
  const counts: PreviewCounts = { total: candidates.length, free: 0, waiting: 0, full: 0, mine: 0, laterFrom }
  for (const s of candidates) {
    if (mine.has(s.id)) counts.mine++
    else if ((occupiedByShift.get(s.id) ?? 0) < s.capacity) counts.free++
    else if (s.waitlistEnabled) counts.waiting++
    else counts.full++
  }
  return counts
}

export type CreateSeriesResult =
  | { kind: "created"; seriesId: string; result: MaterializeResult }
  | { kind: "exists" }

/**
 * Signs the person up for the series and produces the dates already open. Their consent to the
 * charter is the one given for the origin registration, copied onto each date. The dates produced
 * now are shown on the page at once: marked as told, no email for them.
 */
export async function createSeries(who: Who, origin: SeriesOrigin, untilDay: Date | null, now: Date): Promise<CreateSeriesResult> {
  let seriesId: string
  try {
    ({ id: seriesId } = await prisma.registrationSeries.create({
      data: {
        eventId: who.eventId, volunteerId: who.volunteerId, recurrenceId: origin.rule.id, startTime: origin.shift.startTime,
        fromDay: origin.shift.date, untilDay, status: "active", source: "public_form",
        charterAcceptedHash: origin.reg.charterAcceptedHash, charterAcceptedAt: origin.reg.charterAcceptedAt,
        // Leased until the creation pass below is done: the hourly pass would otherwise produce
        // its dates as new ones and email them. If this request dies, the lease ends and the
        // hourly pass takes over, emailing what it adds (the page never reported it).
        lastPassAt: now, leaseUntil: new Date(now.getTime() + SERIES_LEASE_MS),
      },
      select: { id: true },
    }))
  } catch (e) {
    // A live series on this rule and slot already (a double click, two tabs): one is enough.
    if (isUniqueViolation(e)) return { kind: "exists" }
    throw e
  }
  const result = await materializeSeries(seriesId, { now, silent: true })
  await prisma.registrationSeries.updateMany({ where: { id: seriesId }, data: { leaseUntil: null } })
  return { kind: "created", seriesId, result }
}

export type StopSeriesResult = { kind: "not_found" } | { kind: "stopped"; cancelled: number; kept: string[] }

/**
 * The person's reminder choice for one of their live series (#1933). Saved explicitly, so a later
 * change of the event's default no longer moves it. False when the series is not theirs or stopped.
 */
export async function setSeriesReminder(who: Who, seriesId: string, mode: SeriesReminderChoice): Promise<boolean> {
  const { count } = await prisma.registrationSeries.updateMany({
    where: { id: seriesId, volunteerId: who.volunteerId, eventId: who.eventId, status: "active" },
    data: { reminderMode: mode },
  })
  return count > 0
}

/** Whether the person holds anything not started yet on the event: a place, a request, a waitlist entry. */
export async function hasLiveAhead(db: Pick<typeof prisma, "registration">, who: Who, timeZone: string, now: Date): Promise<boolean> {
  const held = await db.registration.findMany({
    where: { ...who, status: { in: [...LIVE_STATUSES] } },
    select: { shift: { select: { date: true, startTime: true } } },
  })
  return held.some((r) => shiftStartsAt(r.shift, timeZone).getTime() > now.getTime())
}

/**
 * Stops the series and cancels its dates still ahead, each through the usual self-cancellation
 * (#946 deadlines, waitlist promotion, the organisation told). The stop commits first, under the
 * series lock the production takes too: no date is produced after it. A date past its deadline stays.
 * `onlyIfNothingAhead`: refused, under that lock, once the person holds anything ahead on the event
 * (the link of a cancelled registration, which may stop the series but cancel nothing).
 */
export async function stopSeries(who: Who, seriesId: string, timeZone: string, now: Date, { onlyIfNothingAhead = false } = {}): Promise<StopSeriesResult> {
  const stopped = await prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "RegistrationSeries"
      WHERE id = ${seriesId} AND "volunteerId" = ${who.volunteerId} AND "eventId" = ${who.eventId} AND status = 'active'
      FOR UPDATE`
    if (!row) return false
    if (onlyIfNothingAhead && await hasLiveAhead(tx, who, timeZone, now)) return false
    await tx.registrationSeries.update({ where: { id: seriesId }, data: { status: "stopped", stoppedAt: now } })
    // Dates a pass logged but never told: the person just stopped and sees them on the page, an
    // email about them now would only confuse. The hourly pass takes active series only.
    await tx.registrationSeriesDate.updateMany({ where: { seriesId, notifiedAt: null }, data: { notifiedAt: now } })
    return true
  })
  if (!stopped) return { kind: "not_found" }

  const regs = await prisma.registration.findMany({
    where: { seriesId, volunteerId: who.volunteerId, eventId: who.eventId, status: { in: [...LIVE_STATUSES] } },
    include: {
      volunteer: { select: { firstName: true, lastName: true, email: true } },
      shift: { select: { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true } },
      event: { select: { id: true, title: true, organizationId: true, kind: true, cancelDeadlineDays: true, cancelDeadlineHours: true, organization: { select: { slug: true, timeZone: true } } } },
    },
    orderBy: { shift: { date: "asc" } },
  })
  let cancelled = 0
  const kept: string[] = []
  for (const registration of regs) {
    // Already started or over: part of the history, not a date to cancel.
    if (shiftStartsAt(registration.shift, timeZone).getTime() <= now.getTime()) continue
    if (!planVolunteerWithdraw(registration.status)) continue
    const out = await withdrawRegistration({ registration, message: null, now, timeZone })
    if (out.kind === "withdrawn") cancelled++
    else if (out.kind === "refused") kept.push(dayKey(registration.shift.date))
  }
  return { kind: "stopped", cancelled, kept }
}

/**
 * The person's live series on this event, with each date as it is now, and the slots they could
 * turn into a series: one offer per rule and slot, on the next date they hold, while the event takes
 * sign-ups and no live series follows that slot.
 */
export async function pageSeries(who: Who, event: CancelDeadlineSetting & Parameters<typeof registrationState>[0], timeZone: string, now: Date): Promise<{ series: PageSeries[]; offers: SeriesOffer[] }> {
  const rows = await prisma.registrationSeries.findMany({
    where: { volunteerId: who.volunteerId, eventId: who.eventId, status: "active", recurrence: { eventId: who.eventId } },
    select: {
      id: true, recurrenceId: true, startTime: true, untilDay: true, reminderMode: true,
      event: {
        select: {
          seriesReminderDefault: true, remindersEnabled: true,
          // Whether « la veille » would send anything (#1933): the event's own rules, or the organisation's J-1.
          reminderRules: { select: { id: true, unit: true, value: true, enabled: true, archivedAt: true } },
          organization: { select: { notificationSettings: true } },
        },
      },
      handovers: { where: { status: { in: ["open", "approval"] } }, select: { id: true, recipientEmail: true, status: true, expiresAt: true }, take: 1 },
      recurrence: { select: { ...RULE_SELECT, roleName: true, endTime: true } },
      dates: {
        orderBy: { day: "asc" },
        select: {
          day: true, outcome: true, reason: true,
          registration: { select: { id: true, status: true, waitingPosition: true, volunteerId: true, shift: { select: { date: true, startTime: true, endTime: true } } } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  })
  const series: PageSeries[] = rows.filter((r) => r.recurrence).map((r) => {
    const rule = r.recurrence!
    // The slot's end: a rule cuts its range into slots, the shifts of this one carry it.
    const endTime = r.dates.find((d) => d.registration)?.registration?.shift.endTime ?? rule.endTime
    return {
      id: r.id,
      pattern: { weekdays: rule.weekdays, everyWeeks: rule.everyWeeks, monthWeeks: rule.monthWeeks },
      roleName: rule.roleName,
      startTime: r.startTime,
      endTime,
      untilDay: dayKey(r.untilDay ?? rule.untilDate),
      reminder: effectiveSeriesReminderMode(r.reminderMode, r.event.seriesReminderDefault),
      remindersOff: !r.event.remindersEnabled,
      eveUnavailable: eveReminderUnavailable(r.event.reminderRules, parseNotificationSettings(r.event.organization.notificationSettings).reminders.j1),
      handover: r.handovers[0]
        ? {
            id: r.handovers[0].id, recipientEmail: r.handovers[0].recipientEmail, status: r.handovers[0].status === "approval" ? "approval" : "open",
            // The last instant is exclusive: the day it still works is the day before an exact midnight.
            expiresDay: localDay(new Date(r.handovers[0].expiresAt.getTime() - 1), timeZone),
          }
        : null,
      dates: r.dates.map((d) => {
        const reg = d.registration
        const when = { date: d.day, startTime: r.startTime, endTime }
        return {
          day: dayKey(d.day),
          outcome: d.outcome,
          reason: d.reason,
          past: shiftStartsAt(when, timeZone).getTime() <= now.getTime(),
          registration: reg
            ? {
                id: reg.id, status: reg.status, waitingPosition: reg.waitingPosition, volunteerIsMine: reg.volunteerId === who.volunteerId,
                selfCancel: selfCancelState({ status: reg.status, shift: reg.shift, setting: event, timeZone, now }),
              }
            : null,
        }
      }),
    }
  })

  const offers: SeriesOffer[] = []
  if (registrationState(event, now).open) {
    const followed = new Set(rows.map((r) => `${r.recurrenceId}|${r.startTime}`))
    const held = await prisma.registration.findMany({
      where: { volunteerId: who.volunteerId, eventId: who.eventId, status: { in: [...LIVE_STATUSES] }, shift: { recurrence: { eventId: who.eventId } } },
      select: { id: true, shift: { select: { date: true, startTime: true, endTime: true, roleName: true, recurrenceId: true, recurrence: { select: { ...RULE_SELECT } } } } },
      orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }],
    })
    for (const r of held) {
      const rule = r.shift.recurrence!
      const key = `${rule.id}|${r.shift.startTime}`
      if (followed.has(key)) continue
      if (shiftStartsAt(r.shift, timeZone).getTime() <= now.getTime()) continue
      // Nothing left to follow after this date: the rule ends with it.
      if (dayKey(r.shift.date) >= dayKey(rule.untilDate)) continue
      followed.add(key)
      offers.push({
        registrationId: r.id,
        ruleId: rule.id,
        pattern: { weekdays: rule.weekdays, everyWeeks: rule.everyWeeks, monthWeeks: rule.monthWeeks },
        roleName: r.shift.roleName,
        startTime: r.shift.startTime,
        endTime: r.shift.endTime,
        firstDay: dayKey(r.shift.date),
        ruleUntil: dayKey(rule.untilDate),
      })
    }
  }
  return { series, offers }
}

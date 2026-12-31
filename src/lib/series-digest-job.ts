// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "@/lib/prisma"
import { enqueueNotifications } from "@/lib/notifications/outbox"
import { reportError } from "@/lib/report-error"
import { orgTimeZone } from "@/lib/time-zone"
import { registrationState } from "@/lib/registration-window"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { clockTime, toMin, toMinEnd } from "@/lib/gantt-utils"
import { dayKey, seriesCandidates } from "@/lib/registration-series"
import { seriesTitle } from "@/lib/registration-series-copy"
import { effectiveSeriesReminderMode } from "@/lib/series-reminders"
import { personalPageToken } from "@/lib/registration-series-job"
import { digestMonthDue, digestSections, monthDays, type DigestSeriesInput } from "@/lib/series-digest"
import { frenchRhythm } from "@/lib/rhythm-answer"

/**
 * The monthly digest (#1933, lot 4b), a step of the hourly cron after the series passes. From the
 * 25th of the month (src/lib/series-digest.ts), each person whose series of an event are in
 * « monthly » mode (her choice, else the event's default) gets one email for the next month.
 *
 * One digest per person, event and month in the usual case: the person's active series of the
 * event are locked together, and `RegistrationSeries.digestMonth` is set on the monthly ones in the
 * transaction that queues the email. Only a series that becomes monthly after the digest left
 * (a new one, or a choice changed) gets its own, for its dates alone; the dedupe key names the
 * first series it covers.
 */

/** Groups (person, event) handled per run; the next run takes the rest. */
export const DIGEST_GROUPS_PER_RUN = 200
/** Rows read to find them: the unsent come first (digestMonth null or older). */
const DIGEST_SCAN_ROWS = 5000

export type DigestRunSummary = { groups: number; sent: number; empty: number; failed: number; outOfTime: boolean; failedSteps: string[] }

// The first and the last zones to reach a given local time: no digest is due anywhere when
// neither is in its window, and the run stops before reading anything.
const EARLIEST_ZONE = "Pacific/Kiritimati"
const LATEST_ZONE = "Etc/GMT+12"

const MONTHLY = { OR: [{ reminderMode: "monthly" }, { reminderMode: null, event: { seriesReminderDefault: "monthly" } }] }

type Group = { eventId: string; volunteerId: string; month: string }

/**
 * The (person, event) groups with a digest due and not sent, oldest first. Only organisations whose
 * zone is in the window are read, and only series not marked for the month: rows of a zone still
 * before the 25th, or already done, never fill the scan.
 */
export async function dueDigestGroups(now: Date, limit = DIGEST_GROUPS_PER_RUN): Promise<Group[]> {
  // Every zone in its window agrees on the month: the window ends at the month's end everywhere.
  const month = digestMonthDue(now, EARLIEST_ZONE) ?? digestMonthDue(now, LATEST_ZONE)
  if (!month) return []
  const stored = await prisma.organization.findMany({ distinct: ["timeZone"], select: { timeZone: true } })
  const due = stored.filter((o) => digestMonthDue(now, orgTimeZone(o)) === month).map((o) => o.timeZone)
  if (due.length === 0) return []
  const named = due.filter((z): z is string => z !== null)
  const zones = [...(named.length > 0 ? [{ timeZone: { in: named } }] : []), ...(due.includes(null) ? [{ timeZone: null }] : [])]
  const rows = await prisma.registrationSeries.findMany({
    where: {
      status: "active",
      // An event whose automatic reminders are off sends no digest either; its series stay unmarked,
      // so turning reminders back on in the window still brings it.
      AND: [MONTHLY, { OR: [{ digestMonth: null }, { digestMonth: { not: month } }] }, { event: { remindersEnabled: true, organization: { OR: zones } } }],
    },
    select: { eventId: true, volunteerId: true },
    orderBy: [{ digestMonth: { sort: "asc", nulls: "first" } }, { id: "asc" }],
    take: DIGEST_SCAN_ROWS,
  })
  const groups = new Map<string, Group>()
  for (const r of rows) {
    const key = `${r.eventId}:${r.volunteerId}`
    if (!groups.has(key)) groups.set(key, { eventId: r.eventId, volunteerId: r.volunteerId, month })
    if (groups.size >= limit) break
  }
  return [...groups.values()]
}

/**
 * Sends the digest of one group, or marks it when there is nothing to send: "sent", "empty"
 * (no date in the month, or no address), or "done" (another run marked it first).
 */
export async function sendSeriesDigest(group: Group, now: Date): Promise<"sent" | "empty" | "done"> {
  return prisma.$transaction(async (tx) => {
    // All the person's active series of the event, in a stable order: one digest for all.
    const locked = await tx.$queryRaw<{ id: string; digestMonth: string | null }[]>`
      SELECT "id", "digestMonth" FROM "RegistrationSeries"
      WHERE "eventId" = ${group.eventId} AND "volunteerId" = ${group.volunteerId} AND "status" = 'active'
      ORDER BY "id" FOR UPDATE`
    if (locked.length === 0) return "done"

    const { first, last } = monthDays(group.month)
    const from = new Date(`${first}T00:00:00Z`)
    const to = new Date(`${last}T00:00:00Z`)
    const series = await tx.registrationSeries.findMany({
      where: { id: { in: locked.map((l) => l.id) } },
      select: {
        id: true, eventId: true, recurrenceId: true, startTime: true, fromDay: true, untilDay: true, reminderMode: true, digestMonth: true,
        volunteer: { select: { firstName: true, lastName: true, email: true } },
        event: {
          select: {
            title: true, organizationId: true, seriesReminderDefault: true, remindersEnabled: true, publicStatus: true, registrationsOpen: true,
            registrationOpensAt: true, registrationClosesAt: true, organization: { select: { slug: true, timeZone: true } },
          },
        },
        recurrence: { select: { eventId: true, weekdays: true, everyWeeks: true, monthWeeks: true, roleName: true, startTime: true, endTime: true, slotMinutes: true } },
        dates: {
          where: { day: { gte: from, lte: to } },
          select: { day: true, outcome: true, registration: { select: { status: true, volunteerId: true, shift: { select: { startTime: true, endTime: true } } } } },
        },
      },
      orderBy: { id: "asc" },
    })
    // The monthly series not told for this month yet; a series in another mode is never marked,
    // so switching it to monthly later in the window still brings its digest.
    const pending = series.filter((s) => s.recurrence && s.digestMonth !== group.month && effectiveSeriesReminderMode(s.reminderMode, s.event.seriesReminderDefault) === "monthly")
    // Reminders switched off since the scan: nothing sent, nothing marked.
    if (pending.length === 0 || !pending[0].event.remindersEnabled) return "done"
    await tx.registrationSeries.updateMany({ where: { id: { in: pending.map((s) => s.id) } }, data: { digestMonth: group.month } })
    const person = pending[0].volunteer
    const event = pending[0].event
    if (!person.email) return "empty"

    const timeZone = orgTimeZone(event.organization)
    // Dates to come are listed only while the event takes sign-ups: closed, none will be added.
    const opens = registrationState(event, now).open
    const inputs: DigestSeriesInput[] = []
    for (const s of pending) {
      const rule = s.recurrence!
      if (rule.eventId !== s.eventId) continue
      const span = (x: { startTime: string; endTime: string }) => `${clockTime(x.startTime)}–${clockTime(x.endTime)}`
      const held = s.dates
        .filter((d) => d.outcome !== "refused" && d.registration)
        .map((d) => ({
          day: dayKey(d.day),
          status: d.registration!.volunteerId === group.volunteerId ? d.registration!.status : "gone",
          hours: span(d.registration!.shift),
        }))
      let expected: { day: string; hours: string }[] = []
      if (opens) {
        const singleSlot = toMinEnd(rule.endTime, rule.startTime) - toMin(rule.startTime) <= rule.slotMinutes
        const shifts = await tx.shift.findMany({
          where: { eventId: s.eventId, recurrenceId: s.recurrenceId, status: "open", date: { gte: from, lte: to }, ...(singleSlot ? {} : { startTime: s.startTime }) },
          select: { id: true, date: true, startTime: true, endTime: true, status: true },
        })
        expected = seriesCandidates({
          shifts,
          startTime: singleSlot ? null : s.startTime,
          fromDay: s.fromDay,
          untilDay: s.untilDay,
          loggedDays: s.dates.map((d) => dayKey(d.day)),
          startsAt: (sh) => shiftStartsAt(sh, timeZone),
          now,
        }).map((sh) => ({ day: dayKey(sh.date), hours: span(sh) }))
      }
      const pattern = { weekdays: rule.weekdays, everyWeeks: rule.everyWeeks, monthWeeks: rule.monthWeeks }
      inputs.push({
        title: seriesTitle(frenchRhythm, pattern, rule.roleName),
        series: { pattern, roleName: rule.roleName },
        held,
        expected,
      })
    }
    const sections = digestSections(inputs)
    if (!sections) return "empty"

    const editToken = await personalPageToken(tx, group.eventId, group.volunteerId, "series_digest.token")
    const name = `${person.firstName} ${person.lastName}`
    const ids = await enqueueNotifications([{
      kind: "series_digest",
      recipient: { email: person.email, name },
      dedupeKey: `series_digest:${group.eventId}:${group.volunteerId}:${group.month}:${pending[0].id}`,
      organizationId: event.organizationId,
      volunteerId: group.volunteerId,
      data: { volunteerName: name, eventTitle: event.title, month: group.month, sections, orgSlug: event.organization.slug, editToken },
    }], tx, { organizationId: event.organizationId })
    return ids.length > 0 ? "sent" : "empty"
  })
}

/** One run: the due groups until they run out or `budgetMs` is spent; one failure never stops the others. */
export async function runSeriesDigests(opts: { now?: () => Date; budgetMs: number; limit?: number }): Promise<DigestRunSummary> {
  const clock = opts.now ?? (() => new Date())
  const started = Date.now()
  const summary: DigestRunSummary = { groups: 0, sent: 0, empty: 0, failed: 0, outOfTime: false, failedSteps: [] }
  const groups = await dueDigestGroups(clock(), opts.limit)
  summary.groups = groups.length
  for (const group of groups) {
    if (Date.now() - started > opts.budgetMs) {
      summary.outOfTime = true
      break
    }
    try {
      const result = await sendSeriesDigest(group, clock())
      if (result === "sent") summary.sent++
      else if (result === "empty") summary.empty++
    } catch (e) {
      reportError("series_digest.send")(e)
      summary.failed++
      if (!summary.failedSteps.includes("series_digest")) summary.failedSteps.push("series_digest")
    }
  }
  return summary
}

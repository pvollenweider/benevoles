// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Prisma } from "@/generated/prisma/client"
import { effectiveSeriesReminderMode, eveReminderUnavailable } from "@/lib/series-reminders"
import { parseNotificationSettings } from "@/lib/notification-settings"
import { prisma } from "@/lib/prisma"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { materializeSeries } from "@/lib/registration-series-server"
import { enqueueNotifications } from "@/lib/notifications/outbox"
import { registrationToken } from "@/lib/token-vault"
import { reportError } from "@/lib/report-error"
import { SERIES_LEASE_MS } from "@/lib/registration-series-lease"
import { routineRecapNeeded } from "@/lib/series-digest"

/**
 * Scheduled production of the series (#1921), a step of the hourly cron. Each run takes the
 * active series least recently passed (a lease keeps two runs, or a run and a slow one, off the
 * same series; a crashed run frees it when the lease ends), adds the dates opened since, then
 * sends one recap email for the dates that could not get a place (refused, waiting list): a date
 * given a place is predictable and goes without email (#1933). The recap covers every date logged
 * and not yet told, whichever pass logged it, so a crash between the dates and the email only
 * delays the email: the next run sends it.
 */

/** Series taken per run; the lease (registration-series-lease.ts) is well above a run's budget. */
export const SERIES_PER_RUN = 200
export { SERIES_LEASE_MS }
/** Dates told in one email at most; the rest go in the next run's. */
const RECAP_MAX_DATES = 60

/** `failedSteps` (src/lib/cleanup-steps.ts) marks the run failed when a series failed; counts only, no id. */
export type SeriesRunSummary = { taken: number; produced: number; refused: number; recaps: number; stopped: number; failed: number; outOfTime: boolean; failedSteps: string[] }

/**
 * Claims up to `limit` active series not leased, oldest pass first (never passed first), and
 * stamps them: lastPassAt now, leased for SERIES_LEASE_MS. SKIP LOCKED: two runs never claim the
 * same row.
 */
export async function claimSeries(now: Date, limit = SERIES_PER_RUN): Promise<string[]> {
  const until = new Date(now.getTime() + SERIES_LEASE_MS)
  // Returned in the order taken (the previous pass), which RETURNING alone does not keep: a run
  // short of time then leaves the most recently passed ones for the next.
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    WITH picked AS (
      SELECT "id", "lastPassAt" AS "previous" FROM "RegistrationSeries"
      WHERE "status" = 'active' AND ("leaseUntil" IS NULL OR "leaseUntil" < ${now})
      ORDER BY "lastPassAt" ASC NULLS FIRST, "id" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    ), claimed AS (
      UPDATE "RegistrationSeries" AS s SET "lastPassAt" = ${now}, "leaseUntil" = ${until}
      FROM picked WHERE s."id" = picked."id"
      RETURNING s."id", picked."previous"
    )
    SELECT "id" FROM claimed ORDER BY "previous" ASC NULLS FIRST, "id" ASC`
  return rows.map((r) => r.id)
}

async function release(seriesId: string): Promise<void> {
  await prisma.registrationSeries.updateMany({ where: { id: seriesId }, data: { leaseUntil: null } })
}

/**
 * The token of the person's page for this event, for an email's button: the personal page opens
 * on any of her live links for the event, one already emailed first. Null without one, or when it
 * cannot be read (reported; the email then goes without the button).
 */
export async function personalPageToken(tx: Prisma.TransactionClient, eventId: string, volunteerId: string, errorTag: string): Promise<string | null> {
  const reg = await tx.registration.findFirst({
    where: { eventId, volunteerId, status: { in: [...LIVE_STATUSES] } },
    orderBy: [{ linkEmailedAt: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }],
    select: registrationToken.select,
  })
  try {
    return reg ? registrationToken.reveal(reg) : null
  } catch (e) {
    reportError(errorTag)(e)
    return null
  }
}

/**
 * Queues one recap of the dates logged and not told yet, and marks them told, in one transaction
 * under the series row's lock: one email per group of dates, never two. The dedupe key is the
 * group's first date row, so a retried transaction cannot queue it twice. A member without an
 * address gets nothing (email is the only channel), the dates are marked all the same.
 */
export async function sendSeriesRecap(seriesId: string, now: Date, opts: { routine?: boolean; first?: boolean } = {}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "RegistrationSeries" WHERE "id" = ${seriesId} FOR UPDATE`
    const rows = await tx.registrationSeriesDate.findMany({
      where: { seriesId, notifiedAt: null },
      select: { id: true, day: true, outcome: true, reason: true },
      orderBy: [{ day: "asc" }, { id: "asc" }],
      take: RECAP_MAX_DATES,
    })
    if (rows.length === 0) return false
    // A scheduled pass tells only what needs the person's attention (#1933); the dates it gave a
    // place to are marked told all the same, never sent later.
    const told = opts.routine ? rows.filter((r) => routineRecapNeeded(r.outcome)) : rows
    if (told.length === 0) {
      await tx.registrationSeriesDate.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { notifiedAt: now } })
      return false
    }
    const series = await tx.registrationSeries.findUnique({
      where: { id: seriesId },
      select: {
        eventId: true, volunteerId: true, startTime: true, reminderMode: true,
        volunteer: { select: { firstName: true, lastName: true, email: true } },
        event: {
          select: {
            title: true, organizationId: true, seriesReminderDefault: true, remindersEnabled: true,
            organization: { select: { slug: true, notificationSettings: true } },
            reminderRules: { select: { id: true, unit: true, value: true, enabled: true, archivedAt: true } },
          },
        },
        recurrence: { select: { weekdays: true, everyWeeks: true, monthWeeks: true, roleName: true, endTime: true } },
      },
    })
    let queued = false
    if (series?.recurrence && series.volunteer.email) {
      const editToken = await personalPageToken(tx, series.eventId, series.volunteerId, "registration_series.recap_token")
      const rule = series.recurrence
      const ids = await enqueueNotifications([{
        kind: "series_recap",
        recipient: { email: series.volunteer.email, name: `${series.volunteer.firstName} ${series.volunteer.lastName}` },
        dedupeKey: `series_recap:${seriesId}:${told[0].id}`,
        organizationId: series.event.organizationId,
        volunteerId: series.volunteerId,
        data: {
          volunteerName: `${series.volunteer.firstName} ${series.volunteer.lastName}`,
          eventTitle: series.event.title,
          pattern: { weekdays: rule.weekdays, everyWeeks: rule.everyWeeks, monthWeeks: rule.monthWeeks },
          roleName: rule.roleName,
          startTime: series.startTime,
          endTime: rule.endTime,
          orgSlug: series.event.organization.slug,
          editToken,
          dates: told.map((r) => ({ day: r.day.toISOString().slice(0, 10), outcome: r.outcome, reason: r.reason })),
          // Automatic reminders off for the event: the email promises nothing about them.
          reminder: series.event.remindersEnabled ? effectiveSeriesReminderMode(series.reminderMode, series.event.seriesReminderDefault) : undefined,
          // « La veille » that this event would not send is said as such (#1933).
          eveUnavailable: eveReminderUnavailable(series.event.reminderRules, parseNotificationSettings(series.event.organization.notificationSettings).reminders.j1),
          // Sent as the series starts (form or organiser): where to put the dates in a calendar.
          calendarHint: opts.first === true,
        },
      }], tx, { organizationId: series.event.organizationId })
      queued = ids.length > 0
    }
    await tx.registrationSeriesDate.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { notifiedAt: now } })
    return queued
  })
}

/**
 * One run: claims, produces, tells, until the series run out or `budgetMs` is spent (the series
 * not reached keep their lease until it ends, then come first in the next run). One failing
 * series is reported and skipped, never stopping the others.
 */
export async function runSeriesPasses(opts: { now?: () => Date; budgetMs: number; limit?: number }): Promise<SeriesRunSummary> {
  const clock = opts.now ?? (() => new Date())
  const started = Date.now()
  const summary: SeriesRunSummary = { taken: 0, produced: 0, refused: 0, recaps: 0, stopped: 0, failed: 0, outOfTime: false, failedSteps: [] }
  const ids = await claimSeries(clock(), opts.limit)
  summary.taken = ids.length
  for (const id of ids) {
    if (Date.now() - started > opts.budgetMs) {
      summary.outOfTime = true
      break
    }
    try {
      const now = clock()
      const result = await materializeSeries(id, { now })
      for (const d of result.dates) {
        if (d.outcome === "refused") summary.refused++
        else summary.produced++
      }
      if (result.stopped === "member_gone") summary.stopped++
      if (await sendSeriesRecap(id, now, { routine: true })) summary.recaps++
      await release(id)
    } catch (e) {
      // Reported, the others go on; the run is recorded as failed. The lease holds this one until it ends.
      reportError("registration_series.pass")(e)
      summary.failed++
      if (!summary.failedSteps.includes("series_pass")) summary.failedSteps.push("series_pass")
    }
  }
  return summary
}

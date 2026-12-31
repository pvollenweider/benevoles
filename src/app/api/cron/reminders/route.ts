// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { hasEarlierDeadline, selfCancelDeadline } from "@/lib/cancel-deadline"
import { frenchCancelDeadline } from "@/lib/cancel-deadline-answer"
import { reminderCancelNotice } from "@/lib/cancel-deadline-text"
import { NextResponse } from "next/server"
import { pickShiftInfo, withDayContact, withSectorLeaders } from "@/lib/shift-info"
import { parseNotificationSettings, reminderEnabled } from "@/lib/notification-settings"
import { recordJobRun } from "@/lib/job-runs"
import { env } from "@/lib/env"
import { isCronAuthorized } from "@/lib/cron-auth"
import { prisma } from "@/lib/prisma"
import { sendNotification } from "@/lib/notifications"
import { promoteNextInWaitlist, reconcileWaitlists } from "@/lib/waitlist"
import { expireSignupConfirmations } from "@/lib/signup-confirmation-server"
import { sendPushToVolunteer } from "@/lib/push"
import { reportError } from "@/lib/report-error"
import { deliverOutbox, outboxHealth } from "@/lib/notifications/outbox"
import * as Sentry from "@sentry/nextjs"
import { registrationToken } from "@/lib/token-vault"
import { readLegacyReminderRecipient, type LegacyReminderDb } from "@/lib/org-link-email"
import { orgTimeZone } from "@/lib/time-zone"
import { reminderCandidateDates, remindersDue, type GroupableRegistration } from "@/lib/reminder-groups"
import { REMINDER_WINDOW_HOURS } from "@/lib/automatic-reminders"
import { sendMilestoneOwnerReminders } from "@/lib/milestone-reminders"
import { sendMinimumAlerts } from "@/lib/minimum-alert-job"
import { expireSwapRequests } from "@/lib/shift-swap-server"
import { expireHandovers } from "@/lib/series-handover-server"
import { queueCustomRuleReminders } from "@/lib/reminder-rules-server"
import { claimReminderGroup, releaseReminderGroup } from "@/lib/reminder-claims"
import { formatCalendarDay } from "@/lib/utils"
import { runSeriesPasses } from "@/lib/registration-series-job"
import { runSeriesDigests } from "@/lib/series-digest-job"
import { dayReminderPolicy, legacyReminderKept } from "@/lib/series-reminders"
import { frenchTimes } from "@/lib/spoken-time-answer"

/** The series step stops taking series after four minutes; the rest come first next hour. */
const SERIES_RUN_BUDGET_MS = 4 * 60 * 1000
const DIGEST_RUN_BUDGET_MS = 2 * 60 * 1000

export const dynamic = "force-dynamic"

// Auth: any caller must present `Authorization: Bearer <CRON_SECRET>`.
// In dev, if CRON_SECRET is unset we allow localhost requests so a manual
// `curl http://localhost:3000/api/cron/reminders` works for testing.
function isAuthorized(req: Request): boolean {
  return isCronAuthorized(req, env.CRON_SECRET)
}

type Window = { kind: "reminder_j2" | "reminder_j1" | "reminder_dd"; key: "j2" | "j1" | "dd"; field: "reminderJ2Sent" | "reminderJ1Sent" | "reminderDdSent"; minHours: number; maxHours: number }

// The hours are shared with the reminders box of the admin event page (#705).
const WINDOWS: Window[] = [
  { kind: "reminder_j2", key: "j2", field: "reminderJ2Sent", ...REMINDER_WINDOW_HOURS.j2 },
  { kind: "reminder_j1", key: "j1", field: "reminderJ1Sent", ...REMINDER_WINDOW_HOURS.j1 },
  { kind: "reminder_dd", key: "dd", field: "reminderDdSent", ...REMINDER_WINDOW_HOURS.dd },
]

/**
 * Whether a legacy window stays silent for a day holding series dates (#1933), from the rows as they
 * are now: the series' choices, the event's default, and any one-off place of that day, including
 * one whose reminder already left (it is not in the group, but the day is not « all series »).
 */
async function seriesDayQuiet(
  group: { volunteerId: string; eventId: string; localDay: string; registrations: { id: string }[] },
  key: "j2" | "j1" | "dd",
): Promise<boolean> {
  const [fresh, event] = await Promise.all([
    prisma.registration.findMany({ where: { id: { in: group.registrations.map((r) => r.id) } }, select: { series: { select: { reminderMode: true } } } }),
    prisma.event.findUnique({ where: { id: group.eventId }, select: { seriesReminderDefault: true } }),
  ])
  if (legacyReminderKept(dayReminderPolicy(fresh, event?.seriesReminderDefault), key)) return false
  const oneOff = await prisma.registration.count({
    where: {
      eventId: group.eventId, volunteerId: group.volunteerId, status: "active", seriesId: null,
      shift: { status: { not: "cancelled" }, date: new Date(`${group.localDay}T00:00:00.000Z`) },
    },
  })
  return oneOff === 0
}

export async function GET(req: Request) {
  return run(req)
}

export async function POST(req: Request) {
  return run(req)
}

async function run(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const summary = await recordJobRun("reminders", async () => {

  const now = new Date()
  const totals: Record<string, { eligible: number; groups: number; sent: number; failed: number; quiet: number }> = {}
  // Parts of the run that failed (#1834): reported and listed, the parts after them still run.
  const failedSteps: string[] = []
  const failedStep = (name: string) => (e: unknown) => {
    if (!failedSteps.includes(name)) failedSteps.push(name)
    reportError(`reminders.${name}`)(e)
  }

  // Events with their own reminder rules (#1139) never enter the legacy windows below: their
  // unique occurrence is claimed and queued here, then delivered by the outbox at the end of the
  // run like every other queued email. No rule row means the legacy path, unchanged.
  const custom = await queueCustomRuleReminders(now).catch((e) => {
    reportError("reminders.custom")(e)
    return null
  })

  for (const win of WINDOWS) try {
    const lower = new Date(now.getTime() + win.minHours * 3600 * 1000)
    const upper = new Date(now.getTime() + win.maxHours * 3600 * 1000)

    // Pull the active registrations of the days around the window that have not received this
    // reminder yet. The window is
    // computed on the candidate set in JS (cheap with index + status filter), per *group*
    // (#672): several shifts of the same volunteer, event and local day are sent as one email,
    // triggered once the earliest of them enters the window — see groupRemindersByDay.
    const candidates = await prisma.registration.findMany({
      where: {
        status: "active",
        [win.field]: null,
        // An event whose rules are all archived is back in default mode: an archived row is
        // history, not a custom delay, so the legacy windows apply again.
        event: { remindersEnabled: true, publicStatus: "published", reminderRules: { none: { archivedAt: null } } },
        // Only the days around this window: never the whole history of registrations that did
        // not get this reminder (src/lib/reminder-groups.ts, reminderCandidateDates).
        shift: { status: { not: "cancelled" }, date: reminderCandidateDates(lower, upper) },
      },
      include: {
        volunteer: true,
        shift: true,
        // Dates of a series follow its reminder choice (#1933).
        series: { select: { reminderMode: true } },
        event: { include: { organization: { select: { name: true, slug: true, timeZone: true, notificationSettings: true } }, sectorLeaders: { select: { roleName: true, name: true } } } },
      },
    })

    // The organization may have switched this reminder off (#381), per registration's own event.
    const eligible = candidates.filter((r) =>
      reminderEnabled(parseNotificationSettings(r.event.organization.notificationSettings), win.kind),
    )

    const triggered = remindersDue(eligible as (typeof eligible[number] & GroupableRegistration)[], (r) => orgTimeZone(r.event.organization), lower, upper)
    let quiet = 0

    let eligibleShifts = 0
    let sent = 0
    let failed = 0
    for (const group of triggered) {
      // A day held only through series gets no per-date reminder, or only the one of the day before
      // (#1933, src/lib/series-reminders.ts). Read before the claim, and again after it so a choice
      // saved meanwhile wins. Such a group is not marked: it is read again while its window lasts.
      const inSeries = group.registrations.some((r) => r.seriesId)
      if (inSeries && (await seriesDayQuiet(group, win.key))) {
        quiet++
        continue
      }
      eligibleShifts += group.registrations.length
      const [first] = group.registrations
      const shifts = group.registrations.map((r) => ({
        label: r.shift.label,
        roleName: r.shift.roleName,
        date: formatCalendarDay(r.shift.date),
        startTime: r.shift.startTime,
        endTime: r.shift.endTime,
        // The event's day-of contact (#560) when the shift has none, and the role's sector leaders
        // by name: reminders go to confirmed volunteers only.
        ...withSectorLeaders(withDayContact(pickShiftInfo(r.shift, r.event), r.event), r.shift.roleName, r.event.sectorLeaders),
      }))
      // Claimed before the send: two calls running together never both write to the volunteer.
      // A group another call holds is neither sent nor failed here (src/lib/reminder-claims.ts).
      const ids = group.registrations.map((r) => r.id)
      if (!(await claimReminderGroup(ids, win.field, now))) continue
      if (inSeries && (await seriesDayQuiet(group, win.key).catch(() => false))) {
        await releaseReminderGroup(ids, win.field)
        eligibleShifts -= group.registrations.length
        quiet++
        continue
      }
      // Anything that throws from here, building the email or sending it, gives the group back.
      const result = await (async () => {
        // The reminder's main button is the organisation-wide link (#1429, lot B). The rows were
        // selected with the address read then; the token and the current address are read in one
        // transaction, so a token issued now never reaches the old inbox of an address that changed
        // since. A member without an address has no email to send and no link is issued for them.
        const recipient = first.volunteer.email?.trim()
          ? await readLegacyReminderRecipient(prisma as unknown as LegacyReminderDb, {
              volunteerId: first.volunteerId,
              organizationId: first.event.organizationId,
              selectedEmail: first.volunteer.email,
              organizationName: first.event.organization.name,
              now,
            })
          : null
        // The address changed after selection: nothing is sent to the old one. The group is given
        // back below, so a later run writes to the current address.
        if (!recipient) return null
        return sendNotification({
          kind: win.kind,
          recipient: { email: recipient.email, name: first.volunteer.firstName },
          volunteerId: first.volunteerId,
          organizationId: first.event.organizationId,
          eventKind: first.event.kind,
          data: {
            volunteerName: first.volunteer.firstName,
            eventTitle: first.event.title,
            eventId: first.eventId,
            organizationName: first.event.organization.name,
            orgSlug: first.event.organization.slug,
            shifts,
            // Any registration's token of this volunteer+event opens the same personal page,
            // listing every one of their shifts for the event (src/app/api/public/registrations).
            editToken: registrationToken.reveal(first),
            ...(recipient.orgToken ? { orgToken: recipient.orgToken } : {}),
            hoursUntil: Math.max(0, Math.round((group.earliestStart.getTime() - now.getTime()) / (3600 * 1000))),
            // The event's earlier self-cancellation deadline (#946), for the group's first shift.
            cancelNotice: reminderCancelNotice(frenchCancelDeadline, frenchTimes, first.shift, first.event, orgTimeZone(first.event.organization), now, first.event.organization.name),
            cancelClosed: hasEarlierDeadline(first.event) && now >= selfCancelDeadline(first.shift, first.event, orgTimeZone(first.event.organization)),
          },
        })
      })().catch(async (e) => {
        // One group that throws is given back and counted as failed; the others go on (#1834).
        await releaseReminderGroup(ids, win.field).catch(reportError("reminders.release"))
        reportError("reminders.group")(e)
        return undefined
      })
      if (result === undefined) {
        failed++
        continue
      }
      if (result === null) {
        // An address that changed after selection: the claim goes back for the next run.
        await releaseReminderGroup(ids, win.field)
        continue
      }
      if (result.ok) {
        // Every shift of the group stays marked: a later run never re-sends any of them (#672).
        const hoursLabel =
          win.kind === "reminder_j2" ? "dans 2 jours" :
          win.kind === "reminder_j1" ? "demain" : "aujourd'hui"
        const body = group.registrations.length === 1
          ? `Rappel : votre créneau "${first.shift.label}" commence ${hoursLabel}.`
          : `Rappel : vos ${group.registrations.length} créneaux commencent ${hoursLabel}.`
        sendPushToVolunteer(first.volunteerId, {
          title: first.event.title,
          body,
          url: `/my/${registrationToken.reveal(first)}`,
          tag: `reminder-group-${first.volunteerId}-${first.eventId}-${group.localDay}-${win.kind}`,
        }).catch(reportError("push.reminder"))
        sent++
      } else {
        // The whole group is given back, so it is retried together next time (#672).
        await releaseReminderGroup(ids, win.field)
        failed++
      }
    }

    totals[win.kind] = { eligible: eligibleShifts, groups: triggered.length - quiet, sent, failed, quiet }
  } catch (e) {
    failedStep(`window_${win.kind}`)(e)
  }

  // Expire offered waitlist spots and promote next in line
  const expiredOffers = await prisma.registration.findMany({
    where: {
      status: "offered",
      waitingExpiresAt: { lt: now },
    },
    select: { id: true, shiftId: true },
  }).catch((e) => {
    failedStep("expired_offers")(e)
    return []
  })

  for (const reg of expiredOffers) {
    try {
      // Conditional (#264): the volunteer may have confirmed between the read above and now.
      const { count } = await prisma.registration.updateMany({
        where: { id: reg.id, status: "offered", waitingExpiresAt: { lt: now } },
        data: { status: "cancelled" },
      })
      if (count === 0) continue
      await promoteNextInWaitlist(reg.shiftId).catch(reportError("waitlist.promote"))
    } catch (e) {
      // One offer that can't be expired never keeps the others waiting.
      failedStep("expired_offers")(e)
    }
  }

  // Provisional places of public sign-ups whose email confirmation deadline passed (#1253):
  // freed like a withdrawal, then offered to the waitlist of each shift.
  const expiredConfirmations = await expireSignupConfirmations(now).catch((e) => {
    reportError("signup_confirmation.expire")(e)
    return null
  })
  for (const shiftId of expiredConfirmations?.shifts ?? []) {
    await promoteNextInWaitlist(shiftId).catch(reportError("waitlist.promote"))
  }

  // Catch up on promotions that failed after a cancellation: a free spot with people waiting.
  const waitlist = await reconcileWaitlists(now).catch((e) => {
    reportError("waitlist.reconcile")(e)
    return null
  })

  // Shift swap requests past their deadline (#1174): ended as expired, the people told.
  const expiredSwaps = await expireSwapRequests(now).catch((e) => {
    reportError("swaps.expire")(e)
    return null
  })

  // Series handovers nobody answered within seven days (#1923, lot 5d).
  const expiredHandovers = await expireHandovers(now).catch((e) => {
    reportError("series_handover.expire")(e)
    return null
  })

  // Milestone owners whose due day approaches (#985): queued here, delivered just below.
  const milestoneOwners = await sendMilestoneOwnerReminders(now).catch((e) => {
    reportError("milestones.owner_reminders")(e)
    return null
  })

  // Shifts still below their minimum a few days before (#1924), to the organisers who asked for it:
  // after the expired offers and the promotions above, so the counts are current.
  const minimumAlerts = await sendMinimumAlerts(now).catch((e) => {
    failedStep("minimum_alerts")(e)
    return null
  })

  // Retry notifications whose immediate delivery failed (outbox, #293).
  const outbox = await deliverOutbox().catch((e) => {
    reportError("outbox.cron_deliver")(e)
    return null
  })
  // Queue health (#316): alert when delivery is stuck. A row that gave up was already reported
  // when it failed; alerting on it here too would repeat every hour for a day.
  const outboxStatus = await outboxHealth(now).catch((e) => {
    reportError("outbox.health")(e)
    return null
  })
  if (outboxStatus?.stuck) {
    Sentry.captureMessage("Notification outbox unhealthy", { level: "warning", extra: { ...outboxStatus } })
  }

  return {
    runAt: now.toISOString(),
    failedSteps,
    totals,
    custom,
    expiredOffers: expiredOffers.length,
    expiredConfirmations,
    waitlist,
    expiredSwaps,
    expiredHandovers,
    milestoneOwners,
    minimumAlerts,
    outbox,
    outboxStatus,
  }
  })
  // Series of dates (#1921): the dates opened since the last pass, and one recap email each. A step
  // of its own, recorded apart (health page), after the reminders, within its own time budget; a
  // failure never takes the reminders' result with it. Its recap emails leave with the next outbox run.
  const series = await recordJobRun("series", () => runSeriesPasses({ budgetMs: SERIES_RUN_BUDGET_MS })).catch((e) => {
    reportError("registration_series.cron")(e)
    return null
  })
  // Monthly digest of the series (#1933): after the passes, so it lists the dates they just added.
  const seriesDigest = await recordJobRun("series-digest", () => runSeriesDigests({ budgetMs: DIGEST_RUN_BUDGET_MS })).catch((e) => {
    reportError("series_digest.cron")(e)
    return null
  })
  return NextResponse.json({ ...summary, series, seriesDigest })
}

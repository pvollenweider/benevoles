// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The hourly pass of the below-minimum alert (#1924): for each published event whose organisers
 * asked for it, one summary email listing the shifts newly found under their minimum. The rule is
 * in src/lib/minimum-alert.ts.
 *
 * One alert per shift: its ShiftMinimumAlert row is inserted in the transaction that queues the
 * email, so two passes running together never both write about it, and a failed enqueue leaves the
 * shift to the next pass. The outbox delivers (the cron calls deliverOutbox right after).
 */
import { dateText } from "@/lib/dates"
import { prisma } from "./prisma"
import { enqueueNotifications } from "./notifications/outbox"
import { minimumAlertPlan, MINIMUM_ALERT_MAX_DAYS } from "./minimum-alert"
import { ORG_ACCOUNT_ROLE_WHERE } from "./permissions"
import { reportError } from "./report-error"
import { orgTimeZone } from "./time-zone"

const DAY_MS = 86_400_000

/** One shift of the email, as the template reads it. */
export type MinimumAlertItem = {
  roleName: string
  label: string
  /** « vendredi 25 décembre » */
  day: string
  startTime: string
  endTime: string
  active: number
  requested: number
  minimum: number
}

export async function sendMinimumAlerts(now: Date = new Date()): Promise<{ events: number; shifts: number; enqueued: number; failed: number }> {
  // A wide read (the days around the window in any zone), narrowed per organisation zone by the rule.
  const from = new Date(now.getTime() - 2 * DAY_MS)
  const to = new Date(now.getTime() + (MINIMUM_ALERT_MAX_DAYS + 2) * DAY_MS)
  const events = await prisma.event.findMany({
    where: { minimumAlertDays: { not: null }, publicStatus: "published", organization: { active: true }, shifts: { some: { minVolunteers: { not: null }, date: { gte: from, lte: to } } } },
    select: { id: true },
  })

  const totals = { events: 0, shifts: 0, enqueued: 0, failed: 0 }
  for (const { id } of events) {
    try {
      const done = await alertEvent(id, now, from, to)
      if (done.shifts > 0) totals.events++
      totals.shifts += done.shifts
      totals.enqueued += done.enqueued
    } catch (e) {
      // One event that fails is tried again next hour; the others go on.
      totals.failed++
      reportError("minimum_alert.event")(e)
    }
  }
  return totals
}

async function alertEvent(eventId: string, now: Date, from: Date, to: Date): Promise<{ shifts: number; enqueued: number }> {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({
      where: { id: eventId },
      select: {
        id: true, title: true, kind: true, organizationId: true, minimumAlertDays: true, publicStatus: true,
        organization: { select: { timeZone: true } },
        shifts: {
          // A shift already alerted about is read wherever it was moved to, so its alert can be forgotten.
          where: { OR: [{ minVolunteers: { not: null }, date: { gte: from, lte: to } }, { minimumAlert: { isNot: null }, date: { gte: from } }] },
          orderBy: [{ date: "asc" }, { startTime: "asc" }, { roleName: "asc" }],
          select: {
            id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true, minVolunteers: true, status: true,
            minimumAlert: { select: { shiftId: true } },
            registrations: { where: { status: { in: ["active", "requested"] } }, select: { status: true } },
          },
        },
      },
    })
    const nothing = { shifts: 0, enqueued: 0 }
    if (!event || event.minimumAlertDays == null || event.publicStatus !== "published") return nothing

    const plan = minimumAlertPlan(
      event.shifts.map((s) => ({
        ...s,
        open: s.status !== "closed" && s.status !== "cancelled",
        active: s.registrations.filter((r) => r.status === "active").length,
        requested: s.registrations.filter((r) => r.status === "requested").length,
        alerted: s.minimumAlert != null,
      })),
      { days: event.minimumAlertDays, now, timeZone: orgTimeZone(event.organization) },
    )
    if (plan.forget.length > 0) await tx.shiftMinimumAlert.deleteMany({ where: { shiftId: { in: plan.forget.map((s) => s.id) } } })
    if (plan.alert.length === 0) return nothing

    // The organisation's administrators only: never a front-desk account (#1142). Nobody to write
    // to: nothing is marked, the shifts wait for an active administrator.
    const admins = await tx.adminUser.findMany({ where: { organizationId: event.organizationId, isActive: true, ...ORG_ACCOUNT_ROLE_WHERE }, select: { email: true, name: true } })
    if (admins.length === 0) return nothing

    // Only the rows this pass inserted: a pass running at the same time took the others.
    const claimed = new Set((await tx.shiftMinimumAlert.createManyAndReturn({
      data: plan.alert.map((s) => ({ shiftId: s.id, alertedAt: now })), skipDuplicates: true, select: { shiftId: true },
    })).map((r) => r.shiftId))
    const shifts = plan.alert.filter((s) => claimed.has(s.id))
    if (shifts.length === 0) return nothing

    const items: MinimumAlertItem[] = shifts.map((s) => ({
      roleName: s.roleName, label: s.label, startTime: s.startTime, endTime: s.endTime,
      day: dateText(s.date, "fr", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
      active: s.active, requested: s.requested, minimum: s.minVolunteers!,
    }))
    await enqueueNotifications(admins.map((a) => ({
      kind: "minimum_alert" as const,
      recipient: { email: a.email, name: a.name },
      organizationId: event.organizationId,
      eventKind: event.kind,
      dedupeKey: `minimum_alert:${event.id}:${now.toISOString()}:${a.email.toLowerCase()}`,
      data: { eventId: event.id, eventTitle: event.title, items },
    })), tx, { organizationId: event.organizationId })
    return { shifts: shifts.length, enqueued: admins.length }
  })
}

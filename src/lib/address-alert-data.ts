// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { spoken } from "@/lib/notifications/spoken-fields"
import { prisma } from "./prisma"
import { env } from "./env"
import { IMPORTANT_NOTIFICATION_KINDS, summaryDayKey } from "./delivery-summary"
import { loadAddressStatuses } from "./delivery-outcomes-data"
import { addressHash } from "./notifications/smtp-outcome"
import { enqueueNotifications } from "./notifications/outbox"
import { adminMembersToVerifyUrl } from "./notifications/templates/shared"
import { parseNotificationSettings } from "./notification-settings"
import { shiftEndsAt, shiftStartsAt } from "./cancel-deadline"
import { orgTimeZone } from "./time-zone"
import { RETENTION_DAYS } from "./retention"
import { ORG_ACCOUNT_ROLE_WHERE } from "./permissions"
import { recordJobRun } from "./job-runs"
import {
  ADDRESS_ALERT_QUIET_HOURS,
  ADDRESS_ALERT_WINDOW_HOURS,
  addressAlertDedupeKey,
  alertWindowStart,
  nextShiftSoon,
  type AddressAlertMember,
} from "./address-alert"

export type OrgAddressAlert = { organizationId: string; members: (AddressAlertMember & { id: string; eventKind: string })[] }

const HOUR = 60 * 60 * 1000

/**
 * Members whose current address has just failed for good (an important email rejected since
 * `since`) and who hold a confirmed shift starting soon, per organisation (#1476). Every query is
 * scoped to the organisation of the failed send: a volunteer, a registration or an outcome of
 * another organisation never enters its alert. Someone already refused in the quiet period before
 * the window is left out: one alert, not one per bounce.
 */
export async function loadAddressAlerts(since: Date, now: Date = new Date()): Promise<OrgAddressAlert[]> {
  const important = [...IMPORTANT_NOTIFICATION_KINDS]
  const rows = await prisma.deliveryOutcome.findMany({
    where: { outcome: "rejected_permanent", kind: { in: important }, createdAt: { gte: since }, organizationId: { not: null }, volunteerId: { not: null } },
    select: { organizationId: true, volunteerId: true },
    distinct: ["organizationId", "volunteerId"],
  })
  const byOrg = new Map<string, Set<string>>()
  for (const r of rows) {
    if (!r.organizationId || !r.volunteerId) continue
    byOrg.set(r.organizationId, (byOrg.get(r.organizationId) ?? new Set<string>()).add(r.volunteerId))
  }

  const result: OrgAddressAlert[] = []
  const retentionCutoff = new Date(now.getTime() - RETENTION_DAYS.deliveryOutcome * 24 * HOUR)
  const quietFrom = new Date(since.getTime() - ADDRESS_ALERT_QUIET_HOURS * HOUR)
  // A shift's row carries its calendar day at midnight UTC, whatever the organisation's zone: two
  // days of margin on each side cover every zone, and `nextShiftSoon` then filters on real instants.
  const fromDay = new Date(now.getTime() - 48 * HOUR)
  const untilDay = new Date(now.getTime() + (ADDRESS_ALERT_WINDOW_HOURS + 48) * HOUR)

  for (const [organizationId, idSet] of byOrg) {
    // Already refused shortly before this window: told then, or known since.
    const quiet = await prisma.deliveryOutcome.findMany({
      where: { organizationId, volunteerId: { in: [...idSet] }, outcome: "rejected_permanent", kind: { in: important }, createdAt: { gte: quietFrom, lt: since } },
      select: { volunteerId: true },
      distinct: ["volunteerId"],
    })
    const quietIds = new Set(quiet.map((q) => q.volunteerId))
    const candidateIds = [...idSet].filter((id) => !quietIds.has(id))
    if (candidateIds.length === 0) continue

    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timeZone: true } })
    const timeZone = orgTimeZone(org)
    const volunteers = await prisma.volunteer.findMany({
      where: { id: { in: candidateIds }, organizationId },
      select: { id: true, firstName: true, lastName: true, email: true, phone: true },
    })
    const hashes = new Map(volunteers.map((v) => [v.id, v.email ? addressHash(v.email, env.AUTH_SECRET) : null]))
    const statuses = await loadAddressStatuses(organizationId, volunteers.map((v) => ({ id: v.id, addressHash: hashes.get(v.id) ?? null })), now)
    const flagged = volunteers.filter((v) => statuses.get(v.id)?.kind === "to_verify")
    if (flagged.length === 0) continue
    const flaggedIds = flagged.map((v) => v.id)

    // Confirmed, on a shift that still takes place, in a published event: what the reminders use.
    const registrations = await prisma.registration.findMany({
      where: {
        status: "active",
        volunteerId: { in: flaggedIds },
        shift: { status: { not: "cancelled" }, date: { gte: fromDay, lte: untilDay }, event: { organizationId, publicStatus: "published" } },
      },
      select: {
        volunteerId: true,
        shift: { select: { date: true, startTime: true, endTime: true, roleName: true, label: true, event: { select: { title: true, kind: true } } } },
      },
    })
    const history = await prisma.deliveryOutcome.findMany({
      where: { organizationId, volunteerId: { in: flaggedIds }, kind: { in: important }, createdAt: { gte: retentionCutoff } },
      select: { volunteerId: true, addressHash: true, outcome: true, kind: true, createdAt: true },
    })

    const members: OrgAddressAlert["members"] = []
    for (const v of flagged) {
      const shifts = registrations
        .filter((r) => r.volunteerId === v.id)
        .map((r) => ({
          startsAt: shiftStartsAt(r.shift, timeZone),
          endsAt: shiftEndsAt(r.shift, timeZone),
          startTime: r.shift.startTime,
          endTime: r.shift.endTime,
          roleName: r.shift.roleName,
          label: r.shift.label,
          eventTitle: r.shift.event.title,
          eventKind: r.shift.event.kind,
        }))
      const next = nextShiftSoon(shifts, now) as (typeof shifts)[number] | null
      if (!next) continue
      const hash = hashes.get(v.id) ?? null
      members.push({
        id: v.id,
        name: `${v.firstName} ${v.lastName}`.trim(),
        phone: v.phone?.trim() || null,
        eventTitle: next.eventTitle,
        eventKind: next.eventKind,
        shiftName: next.label && next.label !== next.roleName ? `${next.roleName} · ${next.label}` : next.roleName,
        ...spoken({
          when: ["alertWhen", { startsAt: next.startsAt, startTime: next.startTime, endTime: next.endTime }, now, timeZone],
          refusals: ["refusals", history.filter((o) => o.volunteerId === v.id && o.addressHash === hash).map(({ outcome, kind, createdAt }) => ({ outcome, kind, createdAt })), timeZone],
        }),
      })
    }
    if (members.length > 0) result.push({ organizationId, members: members.sort((a, b) => a.name.localeCompare(b.name, "fr")) })
  }
  return result
}

/**
 * Queues the alert for each organisation concerned, under the same opt-out as the nightly summary.
 * Recipients are the organisation's own active administrators only: unlike the summary, this
 * email carries a phone number, so it never falls back to the instance's notification address.
 * Returns the ids of the queued emails.
 */
export async function enqueueAddressAlerts(since: Date, now: Date = new Date()): Promise<string[]> {
  const alerts = await loadAddressAlerts(since, now)
  const queued: string[] = []
  // One organisation failing does not stop the others (#1803); the run still fails afterwards, so
  // its window is read again next time (the dedupe key keeps the sent ones from repeating).
  let failure: unknown = null
  for (const alert of alerts) {
    try {
      queued.push(...await enqueueAlertFor(alert, now))
    } catch (e) {
      failure ??= e
    }
  }
  if (failure) throw failure
  return queued
}

async function enqueueAlertFor(alert: Awaited<ReturnType<typeof loadAddressAlerts>>[number], now: Date): Promise<string[]> {
  const org = await prisma.organization.findUnique({ where: { id: alert.organizationId }, select: { notificationSettings: true } })
  if (!parseNotificationSettings(org?.notificationSettings).addressesToVerifyAdminEmail) return []
  const recipients = await prisma.adminUser.findMany({
    where: { organizationId: alert.organizationId, isActive: true, ...ORG_ACCOUNT_ROLE_WHERE },
    select: { email: true, name: true },
  })
  if (recipients.length === 0) return []
  const dayKey = summaryDayKey(now)
  return enqueueNotifications(
    recipients.map((r) => ({
      kind: "address_to_verify_alert" as const,
      recipient: { email: r.email, name: r.name },
      organizationId: alert.organizationId,
      // One email may name several events: the words of an activity only when they all are.
      eventKind: alert.members.every((m) => m.eventKind === "activite") ? "activite" : "benevolat",
      // A second guard behind the windows: the same people, the same day, one email.
      dedupeKey: addressAlertDedupeKey(alert.organizationId, dayKey, r.email, alert.members.map((m) => m.id)),
      data: {
        members: alert.members.map(({ id: _id, eventKind: _kind, ...member }) => member),
        membersUrl: adminMembersToVerifyUrl(),
      },
    })),
  )
}

/**
 * One run, recorded as its own job: its window starts where the last successful run's window ended,
 * so two runs never report the same refusal and a missed or failed run is caught up by the next one
 * (#1803: a failed run used to move the window on, and its refusals were never alerted).
 */
export async function runAddressAlerts(now: Date = new Date()): Promise<string[]> {
  const previous = await prisma.jobRun.findUnique({ where: { job: "address-alerts" }, select: { startedAt: true, summary: true } })
  const since = alertWindowStart(previousWindowEnd(previous), now)
  let ids: string[] = []
  await recordJobRun("address-alerts", async () => {
    ids = await enqueueAddressAlerts(since, now)
    return { queued: ids.length, windowEnd: now.toISOString() }
  })
  return ids
}

/**
 * Where the last successful window ended: kept in that run's summary, which a failed run leaves as
 * it was. A run recorded before this field existed falls back to its start.
 */
export function previousWindowEnd(previous: { startedAt: Date; summary: unknown } | null): Date | null {
  if (!previous) return null
  const end = (previous.summary as { windowEnd?: unknown } | null)?.windowEnd
  if (typeof end === "string" && !Number.isNaN(Date.parse(end))) return new Date(end)
  return previous.startedAt
}

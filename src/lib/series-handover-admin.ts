// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { OrgScopedPrisma } from "./prisma-org"
import { LIVE_STATUSES } from "./registration-capacity"
import { orgTimeZone } from "./time-zone"
import { localDay } from "./day-of"
import { readAcceptedTerms, splitHandoverDates } from "./series-handover"

/** One handover of the event, as the organisers' panel shows it (#1923, lot 5d-4). */
export type OrganiserHandover = {
  id: string
  /** "open" (not answered yet) | "approval" (to decide) | an ended status. */
  status: string
  holderName: string
  /** The person's name once they accepted (their record); before that, the address only. */
  recipientName: string | null
  recipientEmail: string
  roleName: string
  startTime: string
  endTime: string
  /** To decide: the dates that would pass now, soonest first. */
  transfer: string[]
  /** To decide: agreed dates that stay with the holder, their deadline passed during the wait. */
  keptDuringWait: string[]
  /** "YYYY-MM-DD": last day to answer (open) or to decide (approval). */
  lastDay: string
  endReason: string | null
  endedDay: string | null
}

const ENDED_DAYS = 60

/**
 * The event's handovers for its organisers: those to decide first (oldest first), then those
 * waiting for the person's answer, then the ones ended in the last 60 days. Org-scoped: another
 * organisation's event answers null. The dates to decide are read as they are now, so the panel
 * says what a decision would really do.
 */
export async function loadOrganiserHandovers(db: OrgScopedPrisma, eventId: string, now: Date): Promise<OrganiserHandover[] | null> {
  const event = await db.event.findFirst({
    where: { id: eventId },
    select: { cancelDeadlineDays: true, cancelDeadlineHours: true, organization: { select: { timeZone: true } } },
  })
  if (!event) return null
  const timeZone = orgTimeZone(event.organization)
  const since = new Date(now.getTime() - ENDED_DAYS * 86_400_000)
  const rows = await db.seriesHandover.findMany({
    // An applied handover carries appliedAt, the others endedAt.
    where: { eventId, OR: [{ status: { in: ["open", "approval"] } }, { endedAt: { gte: since } }, { appliedAt: { gte: since } }] },
    select: {
      id: true, status: true, seriesId: true, volunteerId: true, recipientEmail: true, expiresAt: true, acceptedTerms: true,
      endReason: true, endedAt: true, appliedAt: true, createdAt: true,
      holder: { select: { firstName: true, lastName: true } },
      recipient: { select: { firstName: true, lastName: true } },
      series: { select: { recurrenceId: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 200,
  })
  const recurrences = await db.shiftRecurrence.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.series.recurrenceId).filter((x): x is string => !!x))] } },
    select: { id: true, roleName: true, startTime: true, endTime: true },
  })
  const slot = new Map(recurrences.map((r) => [r.id, r]))
  const deciding = rows.filter((r) => r.status === "approval")
  const regs = deciding.length === 0 ? [] : await db.registration.findMany({
    where: { OR: deciding.map((r) => ({ seriesId: r.seriesId, volunteerId: r.volunteerId })), status: { in: [...LIVE_STATUSES] } },
    select: { id: true, status: true, seriesId: true, volunteerId: true, shift: { select: { id: true, date: true, startTime: true, endTime: true } } },
  })
  const name = (p: { firstName: string; lastName: string } | null) => (p ? `${p.firstName} ${p.lastName}`.trim() : null)

  const out = rows.map((r): OrganiserHandover => {
    const rule = r.series.recurrenceId ? slot.get(r.series.recurrenceId) : undefined
    let transfer: string[] = []
    let keptDuringWait: string[] = []
    if (r.status === "approval") {
      const own = regs.filter((g) => g.seriesId === r.seriesId && g.volunteerId === r.volunteerId)
      const split = splitHandoverDates(own, event, timeZone, now)
      transfer = split.transfer.map((g) => localDayKey(g.shift.date))
      const agreed = new Set(readAcceptedTerms(r.acceptedTerms)?.transfer.map((d) => d.id) ?? [])
      keptDuringWait = split.kept.filter((g) => agreed.has(g.id)).map((g) => localDayKey(g.shift.date))
    }
    return {
      id: r.id,
      status: r.status,
      holderName: name(r.holder) ?? "",
      recipientName: name(r.recipient),
      recipientEmail: r.recipientEmail,
      roleName: rule?.roleName ?? "",
      startTime: rule?.startTime ?? "",
      endTime: rule?.endTime ?? "",
      transfer,
      keptDuringWait,
      lastDay: localDay(new Date(r.expiresAt.getTime() - 1), timeZone),
      endReason: r.endReason,
      endedDay: (r.endedAt ?? r.appliedAt) ? localDay((r.endedAt ?? r.appliedAt)!, timeZone) : null,
    }
  })
  const order = (s: string) => (s === "approval" ? 0 : s === "open" ? 1 : 2)
  return out.sort((a, b) => order(a.status) - order(b.status) || (order(a.status) === 2 ? (b.endedDay ?? "").localeCompare(a.endedDay ?? "") : 0))
}

/** A shift's date is stored at midnight UTC: its key is that day. */
const localDayKey = (d: Date) => d.toISOString().slice(0, 10)

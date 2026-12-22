// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "@/lib/prisma"
import { enqueueNotifications, deliverAfterResponse } from "@/lib/notifications/outbox"
import { reportError } from "@/lib/report-error"
import { orgTimeZone } from "@/lib/time-zone"
import { localDay } from "@/lib/day-of"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { dayKey } from "@/lib/registration-series"
import { splitHandoverDates } from "@/lib/series-handover"
import type { SeriesHandoverOfferData } from "@/lib/notifications/templates/series-handover"

const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").trim().replace(/\/+$/, "")

/** The link the person opens to read and accept a proposal (#1923, lot 5d). */
export function handoverUrl(token: string): string {
  return `${appUrl()}/passation/${encodeURIComponent(token)}`
}

/**
 * Emails the proposal to the address the holder typed (#1923, lot 5d). The token travels only in
 * this email. Best-effort: the proposal stands whatever happens here, and the holder is told
 * whether the email was queued.
 */
export async function queueHandoverOffer(input: { handoverId: string; token: string; now: Date }): Promise<boolean> {
  try {
    const h = await prisma.seriesHandover.findUnique({
      where: { id: input.handoverId },
      select: {
        id: true, recipientEmail: true, expiresAt: true, seriesId: true, volunteerId: true,
        holder: { select: { firstName: true, lastName: true } },
        event: { select: { title: true, organizationId: true, cancelDeadlineDays: true, cancelDeadlineHours: true, organization: { select: { name: true, timeZone: true } } } },
      },
    })
    if (!h) return false
    const timeZone = orgTimeZone(h.event.organization)
    const regs = await prisma.registration.findMany({
      where: { seriesId: h.seriesId, volunteerId: h.volunteerId, status: { in: [...LIVE_STATUSES] } },
      select: { id: true, status: true, shift: { select: { id: true, date: true, startTime: true, endTime: true, roleName: true } } },
    })
    const { transfer } = splitHandoverDates(regs, h.event, timeZone, input.now)
    if (transfer.length === 0) return false
    const first = transfer[0].shift
    const data: SeriesHandoverOfferData = {
      holderName: `${h.holder.firstName} ${h.holder.lastName}`.trim(),
      eventTitle: h.event.title,
      organizationName: h.event.organization.name,
      roleName: first.roleName,
      startTime: first.startTime,
      endTime: first.endTime,
      days: transfer.map((r) => dayKey(r.shift.date)),
      // The last instant is exclusive: the day before it, when it falls exactly at midnight.
      expiresDay: localDay(new Date(h.expiresAt.getTime() - 1), timeZone),
      url: handoverUrl(input.token),
    }
    const ids = await enqueueNotifications([{
      kind: "series_handover_offer",
      recipient: { email: h.recipientEmail, name: "" },
      dedupeKey: `series_handover_offer:${h.id}`,
      organizationId: h.event.organizationId,
      data,
    }], prisma, { organizationId: h.event.organizationId })
    try { deliverAfterResponse(ids) } catch (e) { reportError("series_handover.offer_email.deliver")(e) }
    return ids.length > 0
  } catch (e) {
    reportError("series_handover.offer_email")(e)
    return false
  }
}

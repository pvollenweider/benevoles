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
import type {
  HandoverAudience, HandoverEndOutcome, SeriesHandoverApprovalData, SeriesHandoverDoneData, SeriesHandoverEndedData, SeriesHandoverOfferData,
} from "@/lib/notifications/templates/series-handover"
import type { NotificationPayload } from "@/lib/notifications/types"
import { registrationToken } from "@/lib/token-vault"
import { ORG_ACCOUNT_ROLE_WHERE } from "@/lib/permissions"
import { trimEndChars } from "@/lib/trim-chars"

const appUrl = () => trimEndChars((process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").trim(), "/")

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

export type HandoverNotice =
  | { kind: "done"; days: string[]; kept: string[]; recipientToken: string }
  | { kind: "pending"; days: string[] }
  | { kind: "ended"; outcome: HandoverEndOutcome; reason?: string | null; to: HandoverAudience[] }

/**
 * Emails the outcome of a handover (#1923, lot 5d-3). Done: to the person (with their personal
 * page) and the holder. Pending: to both, and to each organiser who may approve. Ended: to
 * whoever did not end it (`to`). Best-effort, after the commit: the outcome stands whatever
 * happens here.
 */
export async function queueHandoverOutcome(input: { handoverId: string; notice: HandoverNotice; now: Date }): Promise<void> {
  try {
    const h = await prisma.seriesHandover.findUnique({
      where: { id: input.handoverId },
      select: {
        id: true, eventId: true, seriesId: true, volunteerId: true, recipientEmail: true, recipientId: true,
        holder: { select: { firstName: true, lastName: true, email: true } },
        recipient: { select: { firstName: true, lastName: true } },
        event: { select: { id: true, title: true, organizationId: true, cancelDeadlineDays: true, cancelDeadlineHours: true, organization: { select: { name: true, slug: true, timeZone: true } } } },
      },
    })
    if (!h) return
    const { notice } = input
    const timeZone = orgTimeZone(h.event.organization)
    // The holder's own page: a token of one of their registrations of this series.
    const holderReg = await prisma.registration.findFirst({
      where: { seriesId: h.seriesId, volunteerId: h.volunteerId },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      select: { ...registrationToken.select, shift: { select: { roleName: true, startTime: true, endTime: true } } },
    })
    const holderToken = holderReg ? registrationToken.reveal(holderReg) : null
    let days: string[]
    if (notice.kind === "ended") {
      const regs = await prisma.registration.findMany({
        where: { seriesId: h.seriesId, volunteerId: h.volunteerId, status: { in: [...LIVE_STATUSES] } },
        select: { id: true, status: true, shift: { select: { id: true, date: true, startTime: true, endTime: true, roleName: true } } },
      })
      days = splitHandoverDates(regs, h.event, timeZone, input.now).transfer.map((r) => dayKey(r.shift.date))
    } else days = notice.days
    const slot = holderReg?.shift
    const base = {
      holderName: `${h.holder.firstName} ${h.holder.lastName}`.trim(),
      recipientName: h.recipient ? `${h.recipient.firstName} ${h.recipient.lastName}`.trim() : "",
      eventTitle: h.event.title,
      organizationName: h.event.organization.name,
      roleName: slot?.roleName ?? "",
      startTime: slot?.startTime ?? "",
      endTime: slot?.endTime ?? "",
      days,
      orgSlug: h.event.organization.slug,
    }
    const kind = `series_handover_${notice.kind}` as const
    const payloads: NotificationPayload[] = []
    const toRecipient = (data: object) => payloads.push({
      kind, recipient: { email: h.recipientEmail, name: base.recipientName }, ...(h.recipientId ? { volunteerId: h.recipientId } : {}),
      organizationId: h.event.organizationId, dedupeKey: `${kind}:${h.id}:recipient`, data: { ...base, ...data, audience: "recipient" },
    })
    const toHolder = (data: object) => {
      if (!h.holder.email) return
      payloads.push({
        kind, recipient: { email: h.holder.email, name: base.holderName }, volunteerId: h.volunteerId,
        organizationId: h.event.organizationId, dedupeKey: `${kind}:${h.id}:holder`, data: { ...base, ...data, audience: "holder", editToken: holderToken },
      })
    }
    if (notice.kind === "done") {
      toRecipient({ kept: notice.kept, editToken: notice.recipientToken } satisfies Partial<SeriesHandoverDoneData>)
      toHolder({ kept: notice.kept } satisfies Partial<SeriesHandoverDoneData>)
    } else if (notice.kind === "pending") {
      toRecipient({})
      toHolder({})
      // The administrators, as for a swap: a front-desk account approves nothing and is not written to.
      const admins = await prisma.adminUser.findMany({ where: { organizationId: h.event.organizationId, isActive: true, ...ORG_ACCOUNT_ROLE_WHERE }, select: { email: true, name: true } })
      for (const a of admins) {
        const data: SeriesHandoverApprovalData = { eventId: h.eventId, eventTitle: h.event.title, holderName: base.holderName, recipientName: base.recipientName || h.recipientEmail, roleName: base.roleName, startTime: base.startTime, endTime: base.endTime, days }
        payloads.push({
          kind: "series_handover_approval_needed", recipient: { email: a.email, name: a.name ?? undefined }, organizationId: h.event.organizationId,
          dedupeKey: `series_handover_approval_needed:${h.id}:${a.email.toLowerCase()}`, data,
        })
      }
    } else {
      const data = { outcome: notice.outcome, reason: notice.reason ?? null } satisfies Partial<SeriesHandoverEndedData>
      if (notice.to.includes("recipient")) toRecipient(data)
      if (notice.to.includes("holder")) toHolder(data)
    }
    if (payloads.length === 0) return
    const ids = await enqueueNotifications(payloads, prisma, { organizationId: h.event.organizationId })
    try { deliverAfterResponse(ids) } catch (e) { reportError("series_handover.outcome_email.deliver")(e) }
  } catch (e) {
    reportError("series_handover.outcome_email")(e)
  }
}

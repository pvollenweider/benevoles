// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT } from "@/lib/org-lifecycle"
import { dayKey } from "@/lib/registration-series"
import { hasLiveAhead } from "@/lib/registration-series-page"
import type { StoppableSeries } from "@/lib/registration-series-copy"
import { orgTimeZone } from "@/lib/time-zone"
import { registrationToken } from "@/lib/token-vault"
import { todayInZone } from "@/lib/volunteer-absence"

/**
 * The one thing the link of a cancelled registration still does (#1921): stop the person's regular
 * activities on that event. Without it, someone who cancelled their last date while the activity
 * goes on holds no working link, and new dates keep coming. It works only while they hold nothing
 * ahead on the event (a place ahead has its own working link), so stopping cancels nothing. What
 * it reads is what naming the activity takes: no person, date, registration nor organisation.
 * Null when the link stops nothing. Server only.
 */
export async function cancelledLinkSeries(token: string, now: Date) {
  const registration = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: "cancelled", volunteer: { erasedAt: null, mergedIntoId: null } },
    select: {
      volunteerId: true,
      eventId: true,
      event: { select: { organization: { select: { timeZone: true, ...ORG_LIFECYCLE_SELECT } } } },
    },
  })
  if (!registration) return null
  const who = { volunteerId: registration.volunteerId, eventId: registration.eventId }
  const { organization } = registration.event
  const timeZone = orgTimeZone(organization)
  if (await hasLiveAhead(prisma, who, timeZone, now)) return null

  const rows = await prisma.registrationSeries.findMany({
    where: { ...who, status: "active", recurrence: { eventId: who.eventId } },
    select: {
      id: true, startTime: true, untilDay: true,
      recurrence: { select: { weekdays: true, everyWeeks: true, monthWeeks: true, untilDate: true, roleName: true, endTime: true } },
      // A rule cuts its range into slots: the slot's end is the one its shifts carry.
      dates: { where: { registrationId: { not: null } }, take: 1, select: { registration: { select: { shift: { select: { endTime: true } } } } } },
    },
    orderBy: { createdAt: "asc" },
  })
  const today = todayInZone(now, timeZone)
  const series = rows.flatMap((r): StoppableSeries[] => {
    if (!r.recurrence) return []
    const { weekdays, everyWeeks, monthWeeks, roleName, untilDate, endTime } = r.recurrence
    const untilDay = dayKey(r.untilDay ?? untilDate)
    // Over: no date will be added any more, there is nothing to stop.
    if (untilDay < today) return []
    return [{ id: r.id, pattern: { weekdays, everyWeeks, monthWeeks }, roleName, startTime: r.startTime, endTime: r.dates[0]?.registration?.shift.endTime ?? endTime, untilDay }]
  })
  return series.length > 0 ? { who, organization, timeZone, series } : null
}

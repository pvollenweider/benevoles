// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, ORG_UNAVAILABLE_STATUS, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgTimeZone } from "@/lib/time-zone"
import { orgBaseUrl } from "@/lib/urls"
import { hasLevel } from "@/lib/permissions"
import { FEED_REFRESH_HOURS, calendarFeedKeyFromEnv, parseTeamCalendarFeedToken, teamCalendarFeedLinkValid } from "@/lib/calendar-feed"
import { buildTeamCalendar, teamCalendarEntries, TEAM_CALENDAR_PAST_DAYS } from "@/lib/team-calendar"
import { localToday } from "@/lib/volunteer-hours"
import { TOKEN_MISS_RETRY_AFTER, recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("accountAnswers")
const volunteerAnswers = frenchAnswers("volunteerAnswers")

/**
 * GET /api/public/mes-inscriptions/equipe/<token>/calendar.ics (#1938): the organisers' calendar
 * subscription, fetched again and again by calendar apps. Every event of the organisation that is
 * not archived, one entry per event and day, with its fill; no volunteer data (src/lib/team-calendar.ts).
 *
 * The token names one owner or organiser account (src/lib/calendar-feed.ts). It stops (410) with a
 * new address, « Arrêter », the account removed or moved to another organisation, an inactive
 * account or one without an organiser level any more. Same protections as the volunteers' feeds:
 * failed lookups counted, a limit per account before any database read, no-store, no Referer.
 */

const HEADERS = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
}

const text = (body: string, status: number, extra: Record<string, string> = {}) =>
  new NextResponse(body, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8", ...extra } })
const tooManyAttempts = () => text(common("tooMany"), 429, { "Retry-After": String(TOKEN_MISS_RETRY_AFTER) })

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (await tokenLookupsBlocked(req, undefined, "calendar")) return tooManyAttempts()

  const { token } = await params
  const key = calendarFeedKeyFromEnv()
  if (!key) return text(say("calendarFeed.unavailable"), 503)
  const parsed = parseTeamCalendarFeedToken(token, key)
  if (!parsed) {
    await recordTokenMiss(req, undefined, "calendar")
    return text(say("calendarFeed.notFound"), 404)
  }
  if (!(await tokenUseAllowed(`team-calendar-feed:${parsed.adminUserId}`, "calendar"))) return tooManyAttempts()

  const admin = await prisma.adminUser.findUnique({
    where: { id: parsed.adminUserId },
    select: {
      organizationId: true, calendarFeedNonce: true, isActive: true, role: true,
      organization: { select: { name: true, slug: true, timeZone: true, ...ORG_LIFECYCLE_SELECT } },
    },
  })
  if (
    !admin ||
    !admin.organization ||
    !teamCalendarFeedLinkValid(parsed, admin.organizationId, admin.calendarFeedNonce, key) ||
    !admin.isActive ||
    admin.role === "super_admin" ||
    !hasLevel(admin.role, "organizer")
  ) {
    return text(say("calendarFeed.gone"), 410)
  }
  const { organization } = admin
  const organizationId = admin.organizationId!
  if (!orgLinksOpen(organization)) return text(volunteerAnswers("spaceUnavailable"), ORG_UNAVAILABLE_STATUS)

  const timeZone = orgTimeZone(organization)
  const now = new Date()
  const today = localToday(now, timeZone)
  const from = new Date(`${today}T00:00:00Z`)
  from.setUTCDate(from.getUTCDate() - TEAM_CALENDAR_PAST_DAYS)
  const fromDay = from.toISOString().slice(0, 10)

  const events = await prisma.event.findMany({
    where: { organizationId, publicStatus: { not: "archived" } },
    select: { id: true, title: true, publicStatus: true, location: true },
  })
  const shifts = await prisma.shift.findMany({
    where: { eventId: { in: events.map((e) => e.id) }, status: { not: "cancelled" }, date: { gte: from } },
    select: {
      id: true, eventId: true, roleName: true, label: true, date: true, startTime: true, endTime: true, status: true, capacity: true,
      _count: { select: { registrations: { where: { status: "active" } } } },
    },
  })
  const base = orgBaseUrl(organization.slug)
  const entries = teamCalendarEntries(events, shifts.map((s) => ({ ...s, filled: s._count.registrations })), { timeZone, fromDay, host: new URL(base).hostname })
  const ics = buildTeamCalendar(entries, {
    calendarName: organization.name,
    refreshHours: FEED_REFRESH_HOURS,
    now,
    eventUrl: (id) => `${base.replace(/\/$/, "")}/admin/events/${id}`,
  })
  return new NextResponse(ics, {
    headers: { ...HEADERS, "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="agenda-organisation.ics"' },
  })
}

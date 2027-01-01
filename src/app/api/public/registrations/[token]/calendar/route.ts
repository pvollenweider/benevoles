// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { serverTexts } from "@/i18n/answers"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, ORG_UNAVAILABLE_STATUS, orgLinksOpen } from "@/lib/org-lifecycle"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { registrationToken } from "@/lib/token-vault"
import { orgTimeZone } from "@/lib/time-zone"
import { eventPublicUrl, orgBaseUrl } from "@/lib/urls"
import { buildIcs } from "@/lib/ics"
import { icsShiftsFor } from "@/lib/calendar-feed"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { replySentence } from "@/lib/route-replies"

const say = serverTexts("volunteerAnswers")

/**
 * GET /api/public/registrations/[token]/calendar (#480): the volunteer's confirmed shifts of the
 * event as an .ics file, or one of them with ?registration=<id>. Only with a valid personal link;
 * waitlist entries and offers are left out; nothing about other volunteers. A one-off file: the
 * address that updates itself is the subscription (#961, ../calendar.ics).
 */
/** Errors as a small page, not JSON: the link has a download attribute, a JSON body would be saved as a file. */
function errorPage(message: string, status: number) {
  const html = `<!doctype html><html lang="${currentLocale()}"><meta charset="utf-8"><title>${say("calendarFile.title")}</title><body style="font-family:system-ui;padding:2rem"><h1 style="font-size:1.2rem">${say("calendarFile.unavailable")}</h1><p>${message}</p></body></html>`
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const rl = await rateLimit(getClientIp(req), "reg-calendar", 30, 60 * 60 * 1000)
  if (!rl.ok) return errorPage(replySentence("tooManyHour"), 429)

  const { token } = await params
  const only = new URL(req.url).searchParams.get("registration")

  const registration = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: { in: [...LIVE_STATUSES] } },
    include: { event: { select: { id: true, slug: true, publicStatus: true, title: true, location: true, latitude: true, longitude: true, updatedAt: true, organization: { select: { slug: true, timeZone: true, updatedAt: true, ...ORG_LIFECYCLE_SELECT } } } } },
  })
  if (!registration) return errorPage(replySentence("notFound"), 404)
  if (!orgLinksOpen(registration.event.organization)) return errorPage(say("spaceUnavailable"), ORG_UNAVAILABLE_STATUS)

  const regs = await prisma.registration.findMany({
    where: { volunteerId: registration.volunteerId, eventId: registration.eventId, status: "active", ...(only ? { id: only } : {}) },
    include: { shift: true },
    orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }],
  })
  if (regs.length === 0) return errorPage(replySentence("noShiftToAdd"), 404)

  const event = registration.event
  const base = orgBaseUrl(event.organization.slug)
  // What each entry links to, as in the calendar feed: the event's page while published, else the
  // organisation's. Never the personal link: a downloaded file ends up in shared and synced
  // calendars, and that link opens the person's page and their cancellations.
  const url = event.publicStatus === "published" ? eventPublicUrl(event.organization.slug, event.slug) : base
  const ics = buildIcs(icsShiftsFor(regs, event, { url, orgUpdatedAt: event.organization.updatedAt }), {
    timeZone: orgTimeZone(event.organization),
    host: new URL(base).hostname,
    note: say("calendar.downloadNote"),
  })
  const name = only ? "creneau" : "mes-creneaux"
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.ics"`,
      "Cache-Control": "private, no-store",
    },
  })
}

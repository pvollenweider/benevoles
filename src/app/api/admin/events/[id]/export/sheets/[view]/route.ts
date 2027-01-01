// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { serverTexts } from "@/i18n/answers"
import { dateText } from "@/lib/dates"
import { eventKindOf, volunteeringOnly } from "@/lib/event-kind"
import { NextResponse } from "next/server"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { contactPhone } from "@/lib/contact-phone"
import { orgTimeZone } from "@/lib/time-zone"
import { isSheetView, renderSheet, weekCountsHidden, weekCountsToggleHref, weekDaysTogether, weekDaysToggleHref, weekPaperA3, weekPaperToggleHref } from "@/lib/print-sheets"
import { answerSummary, answerSummarySelectFor } from "@/lib/question-answer-summary"
import { withDayContact, withSectorLeaders } from "@/lib/shift-info"
import { ORG_LOGO_SELECT, orgLogoOf } from "@/lib/org-logo"
import { sectorFilterOfRequest } from "@/lib/sector-filter-data"
import { sectorFilterCaption } from "@/lib/sector-filter"
import { sectorTexts } from "@/lib/sectors-answer"

const say = serverTexts("eventAnswers")

/**
 * GET /api/admin/events/[id]/export/sheets/[view] (#400): one printable sheet of the event.
 * `?secteur=` (#1170) keeps the postes of one sector, read now, and says so under the title.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; view: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id, view } = await params
  if (!isSheetView(view)) return notFoundResponse(say("sheetUnknown"))
  const sector = await sectorFilterOfRequest(guard.db, id, req)
  if (!sector) return notFoundResponse()

  const event = await guard.db.event.findFirst({
    where: { id },
    select: {
      title: true,
      kind: true,
      // Day-of contact (#560): on the individual sheet, handed to the volunteers, for a shift without a contact.
      dayContactName: true,
      dayContactPhone: true,
      organization: { select: { name: true, timeZone: true, logo: ORG_LOGO_SELECT } },
      sectorLeaders: { select: { roleName: true, name: true, email: true } },
      shifts: {
        where: { status: { not: "cancelled" }, ...sector.shiftWhere },
        orderBy: [{ date: "asc" }, { startTime: "asc" }, { displayOrder: "asc" }],
        select: {
          id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true, minVolunteers: true, displayOrder: true,
          locationDetails: true, contactName: true, contactPhone: true, instructions: true,
          registrations: {
            where: { status: "active" },
            select: { phone: true, comment: true, checkedInAt: true, outsideVolunteering: true, volunteer: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } } },
          },
        },
      },
    },
  })
  if (!event) return notFoundResponse()

  // The answers summary (#686) counts every live registration, not only the confirmed ones above.
  const forAnswers = view === "answers" ? await guard.db.event.findFirst({ where: { id }, select: answerSummarySelectFor(sector.shiftWhere) }) : null

  const timeZone = orgTimeZone(event.organization)
  const html = renderSheet(view, {
    kind: eventKindOf(event.kind),
    eventTitle: event.title,
    organizationName: event.organization.name,
    logo: orgLogoOf(guard.organizationId, event.organization.logo),
    printedAt: dateText(new Date(), currentLocale(), { dateStyle: "short", timeStyle: "short", timeZone }),
    leaders: event.sectorLeaders,
    answers: forAnswers ? answerSummary(forAnswers.questions, forAnswers.registrations) : undefined,
    sectorCaption: sectorFilterCaption(sectorTexts(eventKindOf(event.kind)), sector.filter),
    // The week sheet (#1507) can hide its counts for a poster: `?inscrits=masquer`, toggled by a link.
    hideCounts: view === "week" && weekCountsHidden(req.url),
    countsToggleHref: view === "week" ? weekCountsToggleHref(req.url) : null,
    // Every day in one table (`?jours=ensemble`), for an event over several calendar weeks.
    daysTogether: view === "week" && weekDaysTogether(req.url),
    daysToggleHref: view === "week" ? weekDaysToggleHref(req.url) : null,
    // A3 landscape (`?papier=a3`), for a table of many rows on one page.
    paperA3: view === "week" && weekPaperA3(req.url),
    paperToggleHref: view === "week" ? weekPaperToggleHref(req.url) : null,
    // The role's sector leaders by name (#560) on the individual sheet, handed to the volunteers.
    shifts: event.shifts.map((s) => withSectorLeaders(withDayContact({
      id: s.id, roleName: s.roleName, label: s.label, date: s.date.toISOString().slice(0, 10),
      startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, minVolunteers: s.minVolunteers,
      // The postes in the order set in the administration (#1507 review): every sheet and the week CSV agree.
      displayOrder: s.displayOrder,
      locationDetails: s.locationDetails, contactName: s.contactName, contactPhone: s.contactPhone, instructions: s.instructions,
      registrations: s.registrations.map((r) => ({
        id: r.volunteer.id, firstName: r.volunteer.firstName, lastName: r.volunteer.lastName, email: r.volunteer.email,
        phone: contactPhone({ phone: r.phone, volunteer: r.volunteer }), comment: r.comment, checkedIn: !!r.checkedInAt,
        outsideVolunteering: volunteeringOnly(event, r.outsideVolunteering),
      })),
    }, event), s.roleName, event.sectorLeaders)),
  })

  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })
}

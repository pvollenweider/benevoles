// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { badgeOptionsFrom, renderBadges } from "@/lib/print-badges"
import { ORG_LOGO_SELECT, orgLogoOf } from "@/lib/org-logo"
import { sectorFilterOfRequest } from "@/lib/sector-filter-data"
import { sectorFilterCaption } from "@/lib/sector-filter"
import { sectorTexts } from "@/lib/sectors-answer"
import { eventKindOf } from "@/lib/event-kind"

/**
 * GET /api/admin/events/[id]/export/badges (#190): printable badges of the event's active
 * volunteers. `?secteur=` (#1170) keeps the postes of one sector: a badge then lists only the
 * person's shifts there, combined with the poste and person choices.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id } = await params
  const sector = await sectorFilterOfRequest(guard.db, id, req)
  if (!sector) return notFoundResponse()

  const event = await guard.db.event.findFirst({
    where: { id },
    select: {
      title: true,
      kind: true,
      accentColorKey: true,
      organization: { select: { name: true, logo: ORG_LOGO_SELECT } },
      shifts: {
        where: { status: { not: "cancelled" }, ...sector.shiftWhere },
        orderBy: [{ date: "asc" }, { startTime: "asc" }, { displayOrder: "asc" }],
        select: {
          id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true, colorKey: true,
          registrations: {
            where: { status: "active" },
            select: { volunteer: { select: { id: true, firstName: true, lastName: true, email: true } } },
          },
        },
      },
    },
  })
  if (!event) return notFoundResponse()

  const html = renderBadges({
    kind: eventKindOf(event.kind),
    eventTitle: event.title,
    organizationName: event.organization.name,
    logo: orgLogoOf(guard.organizationId, event.organization.logo),
    accentColorKey: event.accentColorKey,
    shifts: event.shifts.map((s) => ({
      id: s.id, roleName: s.roleName, label: s.label, date: s.date.toISOString().slice(0, 10),
      startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, colorKey: s.colorKey,
      registrations: s.registrations.map((r) => ({ id: r.volunteer.id, firstName: r.volunteer.firstName, lastName: r.volunteer.lastName, email: r.volunteer.email, phone: null })),
    })),
    sectorCaption: sectorFilterCaption(sectorTexts(eventKindOf(event.kind)), sector.filter),
  }, badgeOptionsFrom(new URL(req.url).searchParams))

  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })
}

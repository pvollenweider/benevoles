// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { slugify } from "@/lib/utils"
import { eventKindOf } from "@/lib/event-kind"
import { buildWeeks, weeklyCsv } from "@/lib/weekly-grid"
import { sectorFilterOfRequest } from "@/lib/sector-filter-data"
import { sectorFileSuffix } from "@/lib/sector-filter"

/**
 * GET /api/admin/events/[id]/export/week-csv (#1507): the week at a glance as CSV, the same grid as
 * the « Planning de la semaine » sheet. Confirmed volunteers only, as « Prénom N. », no contact
 * details; cancelled shifts left out. `?secteur=` (#1170) keeps the postes of one sector.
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
      title: true, slug: true, kind: true,
      shifts: {
        where: { status: { not: "cancelled" }, ...sector.shiftWhere },
        orderBy: [{ date: "asc" }, { startTime: "asc" }, { displayOrder: "asc" }],
        select: {
          roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true, minVolunteers: true, displayOrder: true,
          registrations: { where: { status: "active" }, select: { volunteer: { select: { firstName: true, lastName: true } } } },
        },
      },
    },
  })
  if (!event) return notFoundResponse()

  const csv = weeklyCsv(buildWeeks(event.shifts.map((s) => ({
    roleName: s.roleName, label: s.label, date: s.date.toISOString().slice(0, 10),
    startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, minVolunteers: s.minVolunteers, displayOrder: s.displayOrder,
    registrations: s.registrations.map((r) => r.volunteer),
  }))), eventKindOf(event.kind))

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="planning-semaine-${slugify(event.title) || event.slug}${sectorFileSuffix(sector.filter)}.csv"`,
      "Cache-Control": "no-store",
    },
  })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { volunteeringOnly } from "@/lib/event-kind"
import { NextResponse } from "next/server"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { attendanceCsv } from "@/lib/attendance"
import { contactPhone } from "@/lib/contact-phone"
import { orgTimeZone } from "@/lib/time-zone"
import { slugify } from "@/lib/utils"
import { answerText } from "@/lib/event-questions"
import { sectorFilterOfRequest } from "@/lib/sector-filter-data"
import { sectorFileSuffix } from "@/lib/sector-filter"
import { eventKindOf } from "@/lib/event-kind"
import { attendanceTexts } from "@/lib/attendance-export-answer"

/**
 * GET /api/admin/events/[id]/export/attendance (#399): the attendance sheet as CSV. `?secteur=`
 * (#1170) keeps the registrations on the postes of one sector, read now; an unknown or foreign
 * sector is ignored.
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
      id: true, kind: true, title: true, slug: true,
      organization: { select: { timeZone: true } },
      // Custom questions (#483), archived ones included: their answers stay until the event goes.
      questions: { orderBy: [{ archivedAt: "asc" }, { position: "asc" }], select: { id: true, label: true, archivedAt: true, answers: { select: { volunteerId: true, values: true } } } },
      registrations: {
        where: { status: "active", ...sector.registrationWhere },
        orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }, { volunteer: { lastName: "asc" } }],
        select: {
          phone: true, checkedInAt: true, attendanceStatus: true, outsideVolunteering: true, volunteerId: true,
          volunteer: { select: { firstName: true, lastName: true, email: true, phone: true } },
          shift: { select: { roleName: true, label: true, date: true, startTime: true, endTime: true } },
        },
      },
    },
  })
  if (!event) return notFoundResponse()

  const questions = (event.questions ?? []).filter((q) => !q.archivedAt || q.answers.length > 0)
  const kind = eventKindOf(event.kind)
  const csv = attendanceCsv(
    event.registrations.map((r) => ({
      firstName: r.volunteer.firstName,
      lastName: r.volunteer.lastName,
      email: r.volunteer.email,
      phone: contactPhone({ phone: r.phone, volunteer: r.volunteer }),
      roleName: r.shift.roleName,
      label: r.shift.label,
      date: r.shift.date.toISOString().slice(0, 10),
      startTime: r.shift.startTime,
      endTime: r.shift.endTime,
      checkedInAt: r.checkedInAt,
      attendanceStatus: r.attendanceStatus,
      outsideVolunteering: volunteeringOnly(event, r.outsideVolunteering),
      answers: questions.map((q) => answerText(q.answers.find((a) => a.volunteerId === r.volunteerId)?.values)),
    })),
    orgTimeZone(event.organization),
    kind,
    questions.map((q) => (q.archivedAt ? attendanceTexts(kind)("retired", { question: q.label }) : q.label)),
  )

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="presences-${slugify(event.title) || event.slug}${sectorFileSuffix(sector.filter)}.csv"`,
      "Cache-Control": "no-store",
    },
  })
}

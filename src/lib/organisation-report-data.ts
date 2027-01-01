// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { serverTexts } from "@/i18n/answers"
import type { OrgScopedPrisma } from "./prisma-org"
import { organisationReport, type OrganisationReport } from "./organisation-report"
import { defaultPeriod, volunteerHourEntries, type Period } from "./volunteer-hours"

const say = serverTexts("memberAnswers")

/**
 * The organisation report of a period (#1939), read through the organisation-scoped client: the
 * printable page and the CSV share it. One query for the period's active registrations (filtered by
 * the shift's calendar day, like the hours export), then the pure aggregation.
 */
export async function loadOrganisationReport(db: OrgScopedPrisma, period: Period, timeZone: string): Promise<OrganisationReport> {
  const registrations = await db.registration.findMany({
    where: { status: "active", shift: { date: { gte: new Date(`${period.from}T00:00:00Z`), lte: new Date(`${period.to}T00:00:00Z`) } } },
    select: {
      id: true, volunteerId: true, status: true, checkedInAt: true, attendanceStatus: true, outsideVolunteering: true,
      shift: { select: { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, status: true } },
      event: { select: { id: true, title: true, kind: true, location: true, startDate: true, endDate: true } },
    },
  })
  const events = new Map(registrations.map((r) => [r.event.id, {
    id: r.event.id, title: r.event.title, location: r.event.location,
    startDate: r.event.startDate.toISOString().slice(0, 10), endDate: r.event.endDate.toISOString().slice(0, 10),
  }]))
  return organisationReport(volunteerHourEntries(registrations, timeZone, period), [...events.values()])
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * The period asked in the query (`from`, `to`), else the last twelve months; « invalid » when the
 * end comes before the start or a date does not exist.
 */
export function reportPeriod(from: string | null | undefined, to: string | null | undefined, now: Date, timeZone: string): Period | "invalid" {
  if (!from && !to) return defaultPeriod(now, timeZone)
  if (!ISO_DATE.test(from ?? "") || !ISO_DATE.test(to ?? "")) return "invalid"
  const real = (d: string) => {
    const t = new Date(`${d}T00:00:00Z`)
    return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d
  }
  if (!real(from!) || !real(to!) || from! > to!) return "invalid"
  return { from: from!, to: to! }
}

export const REPORT_PERIOD_ERROR = () => say("reportPeriod")

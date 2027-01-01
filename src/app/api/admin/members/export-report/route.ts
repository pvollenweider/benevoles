// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { requireOrgSession } from "@/lib/auth-guard"
import { exportFileName } from "@/lib/data-export"
import { orgTimeZone } from "@/lib/time-zone"
import { hourRateOf } from "@/lib/volunteer-hour-value"
import { organisationReportCsv } from "@/lib/organisation-report"
import { loadOrganisationReport, REPORT_PERIOD_ERROR, reportPeriod } from "@/lib/organisation-report-data"
// Reads the Organization row for its name, time zone and hourly rate (#867), not a tenant-scoped model.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import { membersExportTexts } from "@/lib/members-export-answer"

/**
 * The organisation report of a period, per event (#1939), as a CSV: one line per event with a
 * counted shift in the period, then the total. Same rules as the hours export (src/lib/organisation-report.ts).
 */
export async function GET(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard

  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true, timeZone: true, volunteerHourRateCents: true, volunteerHourRateCurrency: true, volunteerHourRateSetAt: true } })
  const timeZone = orgTimeZone(org)
  const now = new Date()
  const url = new URL(req.url)
  const period = reportPeriod(url.searchParams.get("from"), url.searchParams.get("to"), now, timeZone)
  if (period === "invalid") return NextResponse.json({ error: REPORT_PERIOD_ERROR() }, { status: 400 })

  const report = await loadOrganisationReport(db, period, timeZone)
  return new NextResponse(organisationReportCsv(membersExportTexts, report, hourRateOf(org)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(`${org?.name ?? "organisation"}-bilan-${period.from}-${period.to}`, now, "csv")}"`,
      "Cache-Control": "no-store",
    },
  })
}

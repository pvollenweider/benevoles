// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { orgTimeZone } from "@/lib/time-zone"
import { ORG_LOGO_SELECT, orgLogoOf } from "@/lib/org-logo"
import { formatMoney, hourRateLabel, hourRateOf, hoursValuation } from "@/lib/volunteer-hour-value"
import { localToday } from "@/lib/volunteer-hours"
import { loadOrganisationReport, REPORT_PERIOD_ERROR, reportPeriod } from "@/lib/organisation-report-data"
import { reportDaysLong, reportHours, reportPeriodLabel, reportSummary } from "@/lib/organisation-report"
import OrgLogoImage from "@/components/OrgLogoImage"
import HelpLink from "@/components/admin/HelpLink"
import PrintButton from "@/components/admin/PrintButton"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Bilan de l'activité bénévole" }

const LINK = "text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const INPUT = "border border-gray-500 rounded-lg px-2 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * The organisation's activity report over a period, per event (#1939): what an association shows
 * its funders. Owner or organizer only (`getOrgContext()`), read through the organisation-scoped
 * client. A GET form chooses the period; the page prints, and the same figures download as CSV.
 */
export default async function OrganisationReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const query = await searchParams
  const org = await ctx.db.organization.findUnique({
    where: { id: ctx.organizationId },
    select: { name: true, timeZone: true, logo: ORG_LOGO_SELECT, volunteerHourRateCents: true, volunteerHourRateCurrency: true, volunteerHourRateSetAt: true },
  })
  const timeZone = orgTimeZone(org)
  const now = new Date()
  const year = Number(localToday(now, timeZone).slice(0, 4))
  const asked = reportPeriod(query.from, query.to, now, timeZone)
  const invalid = asked === "invalid"
  const period = invalid ? { from: query.from ?? `${year}-01-01`, to: query.to ?? `${year}-12-31` } : asked
  const report = invalid ? null : await loadOrganisationReport(ctx.db, period, timeZone)
  const rate = hourRateOf(org)
  const name = org?.name ?? ""
  const logo = org ? orgLogoOf(ctx.organizationId, org.logo) : null
  const showEndedEarly = (report?.total.endedEarlyCount ?? 0) > 0
  const money = (m: { plannedMinutes: number; attestedMinutes: number }) => (rate ? formatMoney(hoursValuation(m, rate).attestedCents, rate.currency) : "")
  const csvHref = `/api/admin/members/export-report?from=${encodeURIComponent(period.from)}&to=${encodeURIComponent(period.to)}`
  const generatedAt = now.toLocaleDateString("fr-FR", { timeZone, day: "numeric", month: "long", year: "numeric" })
  const errorId = "report-period-error"

  return (
    <div className="max-w-5xl mx-auto space-y-4 print:max-w-none">
      <div className="print:hidden space-y-4">
        <div>
          <Link href="/admin/members" className={LINK}><span aria-hidden="true">← </span>Retour aux membres</Link>
          <HelpLink route="/admin/members/report" />
        </div>
        {/* Without a report (invalid period) the article and its h1 are not rendered: the page keeps its title. */}
        {invalid && <h1 className="text-2xl font-bold text-gray-900">Bilan de l&apos;activité bénévole</h1>}
        <section aria-labelledby="report-period" className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <h2 id="report-period" className="text-base font-semibold text-gray-900">Période du bilan</h2>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="report-from" className="block text-xs font-medium text-gray-700 mb-1">Du</label>
              <input id="report-from" name="from" type="date" required defaultValue={period.from} aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined} className={INPUT} />
            </div>
            <div>
              <label htmlFor="report-to" className="block text-xs font-medium text-gray-700 mb-1">Au</label>
              <input id="report-to" name="to" type="date" required defaultValue={period.to} aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined} className={INPUT} />
            </div>
            <button type="submit" className="border border-gray-500 bg-white hover:bg-gray-50 text-gray-900 text-sm font-medium rounded-lg px-4 py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              Afficher le bilan
            </button>
          </form>
          {invalid && <p id={errorId} className="text-sm text-red-700">{REPORT_PERIOD_ERROR}</p>}
          <p className="text-sm text-gray-700 flex flex-wrap gap-x-4 gap-y-1">
            <span>Années complètes :</span>
            {[year - 1, year].map((y) => (
              <a key={y} href={`/admin/members/report?from=${y}-01-01&to=${y}-12-31`} className={LINK}>Année {y}</a>
            ))}
          </p>
          {report && report.lines.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <PrintButton />
              <a href={csvHref} download className={LINK}>Télécharger le bilan (CSV)</a>
            </div>
          )}
        </section>
      </div>

      {report && (
        <article aria-labelledby="report-title" className="org-report bg-white border border-gray-200 rounded-xl p-6 print:border-0 print:rounded-none print:p-0">
          <style>{`
            @media print {
              @page { size: A4 landscape; margin: 1.4cm; }
              .org-report table { page-break-inside: auto; break-inside: auto; }
              .org-report tr { page-break-inside: avoid; break-inside: avoid; }
              .org-report thead { display: table-header-group; }
            }
          `}</style>
          {logo && <OrgLogoImage logo={logo} organizationName={name} nameShownBeside maxWidth={180} maxHeight={64} tile={false} className="block mb-3 print:grayscale" />}
          <h1 id="report-title" className="text-2xl font-bold text-gray-900">Bilan de l&apos;activité bénévole</h1>
          <p className="text-sm text-gray-800 mt-2">{name}</p>
          <p className="text-sm text-gray-800">{reportPeriodLabel(period.from, period.to)}.</p>

          {report.lines.length === 0 ? (
            <p className="text-sm text-gray-800 mt-4">Aucun créneau confirmé sur cette période.</p>
          ) : (
            <>
              <p className="text-base text-gray-900 mt-4">
                {reportSummary(report, rate ? { attested: money(report.total), rate: hourRateLabel(rate) } : null)}
              </p>
              <div tabIndex={0} role="region" aria-labelledby="report-caption" className="overflow-x-auto print:overflow-visible mt-4 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                <table className="w-full min-w-[52rem] print:min-w-0 text-sm border-collapse">
                  <caption id="report-caption" className="text-left text-sm font-semibold text-gray-900 mb-2">Détail par événement</caption>
                  <thead>
                    <tr className="border-b border-gray-400 text-gray-900">
                      <th scope="col" className="text-left py-1 pr-3">Événement</th>
                      <th scope="col" className="text-left py-1 pr-3">Lieu</th>
                      <th scope="col" className="text-left py-1 pr-3">Dates</th>
                      <th scope="col" className="text-right py-1 pr-3">Bénévoles</th>
                      <th scope="col" className="text-right py-1 pr-3">Créneaux</th>
                      <th scope="col" className="text-right py-1 pr-3">Participations</th>
                      <th scope="col" className="text-right py-1 pr-3">Heures prévues</th>
                      <th scope="col" className="text-right py-1 pr-3">Heures attestées</th>
                      {showEndedEarly && <th scope="col" className="text-right py-1 pr-3">Participations terminées avant la fin</th>}
                      {rate && <th scope="col" className="text-right py-1">Valeur estimée des heures attestées</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {report.lines.map((l) => (
                      <tr key={l.event.id} className="border-b border-gray-200 align-top">
                        <td className="py-1 pr-3 text-gray-900">{l.event.title}</td>
                        <td className="py-1 pr-3 text-gray-800">{l.event.location ?? ""}</td>
                        <td className="py-1 pr-3 text-gray-800">{reportDaysLong(l.firstDay, l.lastDay)}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{l.volunteers}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{l.shifts}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{l.participations}</td>
                        <td className="py-1 pr-3 text-right tabular-nums whitespace-nowrap">{reportHours(l.plannedMinutes)}</td>
                        <td className="py-1 pr-3 text-right tabular-nums whitespace-nowrap">{reportHours(l.attestedMinutes)}</td>
                        {showEndedEarly && <td className="py-1 pr-3 text-right tabular-nums">{l.endedEarlyCount}</td>}
                        {rate && <td className="py-1 text-right tabular-nums whitespace-nowrap">{money(l)}</td>}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-400 font-semibold text-gray-900">
                      <th scope="row" colSpan={3} className="py-1 pr-3 text-left">Total</th>
                      <td className="py-1 pr-3 text-right tabular-nums">{report.total.volunteers}</td>
                      <td className="py-1 pr-3 text-right tabular-nums">{report.total.shifts}</td>
                      <td className="py-1 pr-3 text-right tabular-nums">{report.total.participations}</td>
                      <td className="py-1 pr-3 text-right tabular-nums whitespace-nowrap">{reportHours(report.total.plannedMinutes)}</td>
                      <td className="py-1 pr-3 text-right tabular-nums whitespace-nowrap">{reportHours(report.total.attestedMinutes)}</td>
                      {showEndedEarly && <td className="py-1 pr-3 text-right tabular-nums">{report.total.endedEarlyCount}</td>}
                      {rate && <td className="py-1 text-right tabular-nums whitespace-nowrap">{money(report.total)}</td>}
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="text-sm text-gray-700 mt-4 space-y-1">
                <p>Le total des bénévoles compte chaque personne une seule fois, même si elle a participé à plusieurs événements.</p>
                <p>Heures attestées : celles des créneaux dont la présence a été pointée. Une participation terminée avant la fin compte comme participation, sans heures attestées.</p>
                {report.overlapAcrossEvents && <p>Une même personne a tenu des créneaux de deux événements en même temps : ce temps est compté une seule fois dans le total, qui est donc plus petit que la somme des lignes.</p>}
                {rate && <p>Valeur estimée au taux de {hourRateLabel(rate)}, fixé par l&apos;association.</p>}
                <p>Document établi le {generatedAt}.</p>
              </div>
            </>
          )}
        </article>
      )}
    </div>
  )
}

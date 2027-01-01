// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { getTranslations } from "next-intl/server"
import { isVolunteering, volunteeringOnly } from "@/lib/event-kind"
import { loadReturningVolunteerIds } from "@/lib/returning-volunteers"
import { leaderRoleNamesOf } from "@/lib/leader-scope"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import HelpLink from "@/components/admin/HelpLink"
import { getOrgContext } from "@/lib/auth-guard"
import { SHEET_VIEWS } from "@/lib/print-sheets"
import { reprintOptions } from "@/lib/print-badges"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { eventSummary, type EventSummaryRegistration } from "@/lib/event-summary"
import { fmtDuration } from "@/lib/signup-recap"
import { orgTimeZone } from "@/lib/time-zone"
import { formatMoney, hourRateLabel, hourRateOf, hoursValuation } from "@/lib/volunteer-hour-value"
import { StaffingStateSuffix } from "@/components/admin/StaffingShiftLine"
import SectorFilter from "@/components/admin/SectorFilter"
import { loadSectorFilter } from "@/lib/sector-filter-data"
import { SECTOR_FILTER_PARAM, documentsScopeAnnouncement, sectorFilterCaption, sectorFilterOptions, sectorFilterValue, withSectorFilter } from "@/lib/sector-filter"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("documents"))("title") }
}

const linkClass =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

// Shift.date is a UTC midnight for the calendar day.
const day = (d: Date) => dateText(d, currentLocale(), { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })

/**
 * Reports of an event (#400): sheets for volunteers, then organizer-only documents (the full export
 * first), badges, and the JSON archive last. Reports open in a new tab and are printed from there.
 */
export default async function ReportsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ secteur?: string | string[] }> }) {
  const t = await getTranslations("documents")
  const tShared = await getTranslations("organiserCommon")
  const tSheets = await getTranslations("printSheets")
  const tBadges = await getTranslations("printBadges")
  const tSectors = await getTranslations("sectors")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  // The « Secteur » filter (#1170): the documents, the badges and the summary keep the sector's
  // postes only, read now; the JSON archive stays whole.
  const sector = await loadSectorFilter(ctx.db, id, (await searchParams).secteur)
  if (!sector) notFound()
  const sectorValue = sectorFilterValue(sector.filter)
  const sectorCaption = sectorFilterCaption(tSectors, sector.filter)
  const [event, org] = await Promise.all([
    ctx.db.event.findFirst({
      where: { id },
      select: {
        id: true, kind: true, title: true, startDate: true, endDate: true,
        shifts: {
          where: { status: { not: "cancelled" }, ...sector.shiftWhere },
          orderBy: { displayOrder: "asc" },
          select: {
            id: true, roleName: true, sectorId: true, updatedAt: true, label: true, date: true, startTime: true, endTime: true, capacity: true, minVolunteers: true, status: true,
            registrations: {
              where: { status: { in: [...LIVE_STATUSES] } },
              select: { status: true, checkedInAt: true, attendanceStatus: true, outsideVolunteering: true, volunteerId: true, volunteer: { select: { id: true, firstName: true, lastName: true, email: true } } },
            },
          },
        },
        sectorLeaders: { select: { roleName: true, sectorId: true } },
        sectors: { select: { id: true, archivedAt: true } },
      },
    }),
    ctx.db.organization.findUnique({ where: { id: ctx.organizationId }, select: { timeZone: true, volunteerHourRateCents: true, volunteerHourRateCurrency: true, volunteerHourRateSetAt: true } }),
  ])
  if (!event) notFound()
  const roles = [...new Set(event.shifts.map((s) => s.roleName))]
  // For the badge reprint: one option per volunteer id; two homonyms are told apart by their email.
  const volunteers = reprintOptions(
    tBadges,
    event.shifts.flatMap((s) => s.registrations.filter((r) => r.status === "active").map((r) => ({ ...r.volunteer, post: s.roleName }))),
  )
  const base = `/api/admin/events/${event.id}/export`
  const forVolunteers = SHEET_VIEWS.filter((v) => v.audience === "volunteers")
  const forOrganizers = SHEET_VIEWS.filter((v) => v.audience === "organizers")

  // Post-event summary (#557): same counting rules as the certificate (#556), reusing staffing.ts
  // for the fill rate and the underfilled list instead of re-deriving them.
  const timeZone = orgTimeZone(org)
  const staffingShifts = event.shifts.map((s) => ({
    id: s.id, roleName: s.roleName, label: s.label, date: s.date.toISOString().slice(0, 10),
    startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, minVolunteers: s.minVolunteers, closed: s.status === "closed",
    active: s.registrations.filter((r) => r.status === "active").length,
    waiting: s.registrations.filter((r) => r.status === "waiting" || r.status === "offered").length,
    requested: s.registrations.filter((r) => r.status === "requested").length,
  }))
  const summaryRegistrations: EventSummaryRegistration[] = event.shifts.flatMap((s) =>
    s.registrations
      .filter((r) => r.status === "active")
      .map((r, i) => ({
        id: `${s.id}-${i}`,
        volunteerId: r.volunteerId,
        status: r.status,
        checkedInAt: r.checkedInAt,
        attendanceStatus: r.attendanceStatus,
        outsideVolunteering: volunteeringOnly(event, r.outsideVolunteering),
        shift: { id: s.id, roleName: s.roleName, label: s.label, date: s.date, startTime: s.startTime, endTime: s.endTime, status: s.status },
        event: { id: event.id, title: event.title, kind: event.kind },
      })),
  )
  // The first-time/returning split (#557), read for this event's volunteers only.
  const returning = await loadReturningVolunteerIds(ctx.db, event, summaryRegistrations.map((r) => r.volunteerId))
  const summary = eventSummary(summaryRegistrations, returning, staffingShifts, leaderRoleNamesOf(event.sectorLeaders, event.shifts, event.sectors), timeZone)
  // Provisional until the event is over (#557): the organizer can still look, but shifts, check-ins
  // and registrations may still change until then.
  const provisional = event.endDate.getTime() > new Date().getTime()
  // Valuing volunteer work (#867): only with the organisation's hourly rate, from the same minutes.
  const hourRate = isVolunteering(event) ? hourRateOf(org) : null
  const valuation = hourRate ? hoursValuation(summary, hourRate) : null

  // A report opens in a new tab and is printed from there; a download saves a file (#384).
  const row = (href: string, name: string, description: string, describedBy?: string, kind: "tab" | "download" = "tab") => {
    const descId = `desc-${href.split("?")[0].split("/").pop()}`
    const describes = [descId, describedBy].filter(Boolean).join(" ")
    return (
      <li key={href} className="px-4 py-3">
        {kind === "download" ? (
          <a href={href} download aria-describedby={describes} className={linkClass}>
            {name}
            <span className="sr-only"> {t("downloads")}</span>
          </a>
        ) : (
          <a href={href} target="_blank" rel="noopener" aria-describedby={describes} className={linkClass}>
            {name}
            <span className="sr-only"> {t("newTab")}</span>
            <span aria-hidden="true" className="ml-1 font-normal text-gray-500">↗</span>
          </a>
        )}
        <p id={descId} className="text-sm text-gray-600">{description}</p>
      </li>
    )
  }

  return (
    <ViewTexts views={["sectors", "shareLink"]}>
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <HelpLink route="/admin/events/[id]/print" />
        <p className="text-sm text-gray-700 mt-1">
          {t("intro")}
        </p>
      </div>

      {sector.offered && (
        <SectorFilter
          options={sectorFilterOptions(tSectors, sector.sectors)}
          value={sectorValue}
          announcement={documentsScopeAnnouncement(tSectors, sector.filter)}
          hint={t("sectorHint")}
        />
      )}

      <section aria-labelledby="reports-volunteers" className="space-y-2">
        <h2 id="reports-volunteers" className="text-base font-semibold text-gray-900">{t("toShow")}</h2>
        <ul role="list" className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
          {forVolunteers.flatMap((v) => [
            row(withSectorFilter(`${base}/sheets/${v.id}`, sector.filter), tSheets(`views.${v.id}.name`), tSheets(`views.${v.id}.description`)),
            // The week at a glance (#1507) also as a spreadsheet, right under it: the same grid, names and places only.
            ...(v.id === "week" ? [row(withSectorFilter(`${base}/week-csv`, sector.filter), t("week.title"), t("week.hint"), undefined, "download")] : []),
          ])}
        </ul>
      </section>

      <section aria-labelledby="reports-organizers" className="space-y-2">
        <h2 id="reports-organizers" className="text-base font-semibold text-gray-900">{t("organisersOnly")}</h2>
        <p id="reports-organizers-note" className="text-sm text-gray-600">{t("phones")}</p>
        <ul role="list" className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
          {row(withSectorFilter(`${base}/pdf`, sector.filter), t("full.title"), t("full.hint"), "reports-organizers-note")}
          {/* The answers summary (#686) has counts only, no phone number: not described by the note. */}
          {forOrganizers.map((v) => row(withSectorFilter(`${base}/sheets/${v.id}`, sector.filter), tSheets(`views.${v.id}.name`), tSheets(`views.${v.id}.description`), v.id === "answers" ? undefined : "reports-organizers-note"))}
        </ul>
      </section>
      <section aria-labelledby="reports-badges" className="space-y-2">
        <h2 id="reports-badges" className="text-base font-semibold text-gray-900">{t("badges.title")}</h2>
        <p id="reports-badges-desc" className="text-sm text-gray-600">{t("badges.hint")}</p>
        {/* A GET form: the options travel in the link, the page opens in a new tab and is printed from there. */}
        <form key={sectorValue} action={`${base}/badges`} method="get" target="_blank" aria-labelledby="reports-badges" className="bg-white border border-gray-200 rounded-xl px-4 py-3 space-y-3">
          {/* Post and person side by side: they combine (a person on a post gets only that post's shifts). */}
          {sectorValue && <input type="hidden" name={SECTOR_FILTER_PARAM} value={sectorValue} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="badges-role" className="block text-sm font-medium text-gray-800 mb-1">{t("badges.poste")}</label>
              <select id="badges-role" name="role" className="w-full border border-gray-500 rounded-xl px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                <option value="">{t("badges.allPostes")}</option>
                {roles.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="badges-volunteer" className="block text-sm font-medium text-gray-800 mb-1">{t("badges.volunteer")}</label>
              <select id="badges-volunteer" name="volunteer" aria-describedby="badges-volunteer-help" className="w-full border border-gray-500 rounded-xl px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                <option value="">{t("badges.allVolunteers")}</option>
                {volunteers.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
            </div>
          </div>
          <p id="badges-volunteer-help" className="text-xs text-gray-600 -mt-1">{t(sectorValue ? "badges.volunteerHintSector" : "badges.volunteerHint")}</p>
          <div>
            <label htmlFor="badges-color" className="block text-sm font-medium text-gray-800 mb-1">{t("badges.colour")}</label>
            <select id="badges-color" name="color" className="w-full sm:w-auto border border-gray-500 rounded-xl px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              <option value="role">{t("badges.colourPoste")}</option>
              <option value="event">{t("badges.colourEvent")}</option>
              <option value="none">{t("badges.blackWhite")}</option>
            </select>
          </div>
          <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
            <legend className="sr-only">{t("badges.content")}</legend>
            <label className="inline-flex items-center gap-2 text-sm text-gray-800"><input type="checkbox" name="lastName" value="1" defaultChecked className="h-4 w-4 rounded border-gray-500" /> {t("badges.surname")}</label>
            <label className="inline-flex items-center gap-2 text-sm text-gray-800"><input type="checkbox" name="shifts" value="1" defaultChecked className="h-4 w-4 rounded border-gray-500" /> {t("badges.shifts")}</label>
          </fieldset>
          <button type="submit" className={linkClass}>
            {t.rich("badges.open", { span: (chunks) => <span className="sr-only">{chunks}</span> })}
            <span aria-hidden="true" className="ml-1 font-normal text-gray-500">↗</span>
          </button>
        </form>
      </section>
      <section aria-labelledby="reports-summary" className="space-y-3">
        <h2 id="reports-summary" className="text-base font-semibold text-gray-900">{t("summary.title")}</h2>
        {sectorCaption && <p className="text-sm text-gray-700">{t("summary.sector", { sector: sectorCaption })}</p>}
        {provisional && (
          // Plain <p>, not role="status": this is static server-rendered content, present from the
          // first paint, not a live region update — nothing changes after the page loads (#557 a11y review).
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2">
            {t("summary.provisional", { date: day(event.endDate) })}
          </p>
        )}
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">{t("summary.volunteers")}</h3>
            <p className="text-sm text-gray-800 mt-1">
              {t.rich("summary.people", { count: summary.distinctVolunteers, first: String(summary.firstTimeCount), returning: String(summary.returningCount), strong: (chunks) => <strong className="tabular-nums">{chunks}</strong> })}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-900">{t("summary.attendance")}</h3>
            <p className="text-sm text-gray-800 mt-1">
              {t.rich("summary.recorded", { recorded: String(summary.shiftsWithPresence), count: summary.shiftsConfirmed, strong: (chunks) => <strong className="tabular-nums">{chunks}</strong> })}
              {summary.checkInUsage === "none" && t("summary.noneRecorded")}
              {summary.checkInUsage === "partial" && t("summary.partlyRecorded", { count: summary.shiftsWithoutPresence })}
              {summary.checkInUsage === "full" && t("summary.allRecorded")}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-900">{t("summary.hours")}</h3>
            <p className="text-sm text-gray-800 mt-1">
              {t.rich("summary.plannedHours", { planned: fmtDuration(summary.plannedMinutes), attested: fmtDuration(summary.attestedMinutes), strong: (chunks) => <strong>{chunks}</strong> })}
            </p>
            {summary.endedEarlyCount > 0 && (
              // A left-early participation is a recorded participation whose duration is unknown:
              // a count beside the attested figures, never hours (#1141).
              <p className="text-sm text-gray-800 mt-1">
                {t("summary.endedEarly", { count: summary.endedEarlyCount })}
              </p>
            )}
            {hourRate && valuation && (
              <p className="text-sm text-gray-800 mt-1">
                {t.rich(hourRate.setAt ? "summary.valueSetOn" : "summary.value", {
                  planned: formatMoney(valuation.plannedCents, hourRate.currency), attested: formatMoney(valuation.attestedCents, hourRate.currency), rate: hourRateLabel(tShared, hourRate),
                  date: hourRate.setAt ? dateText(hourRate.setAt, currentLocale(), { timeZone, day: "numeric", month: "long", year: "numeric" }) : "",
                  strong: (chunks) => <strong>{chunks}</strong>,
                })}
              </p>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-900">{t("summary.filling")}</h3>
            <p className="text-sm text-gray-800 mt-1">
              {t.rich("summary.filled", { count: summary.fillOverall.filled, capacity: String(summary.fillOverall.capacity), scope: t(sectorCaption ? "summary.thesePostes" : "summary.allPostes"), strong: (chunks) => <strong className="tabular-nums">{chunks}</strong> })}
            </p>
            {summary.fillByRole.length > 0 && (
              <table className="w-full text-sm border-collapse mt-2">
                <caption className="text-left text-sm font-semibold text-gray-900 mb-1">{t("summary.byPoste")}</caption>
                <thead>
                  <tr className="border-b-2 border-gray-400">
                    <th scope="col" className="text-left py-1 pr-2">{t("summary.poste")}</th>
                    <th scope="col" className="text-left py-1">{t("summary.taken")}</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.fillByRole.map((r) => (
                    <tr key={r.roleName} className="border-b border-gray-200">
                      <th scope="row" className="text-left font-normal py-1 pr-2">{r.roleName}</th>
                      <td className="py-1 tabular-nums">{t("summary.ofPlaces", { count: r.filled, capacity: r.capacity })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {summary.underfilled.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-gray-900">{t("summary.incomplete", { count: summary.underfilled.length })}</h3>
              {summary.belowMinimum.length > 0 && (
                <p className="text-sm text-gray-800 mt-1">
                  {t.rich("summary.belowMinimum", { count: summary.belowMinimum.length, strong: (chunks) => <strong className="tabular-nums">{chunks}</strong> })}
                </p>
              )}
              {/* role="list": Safari/VoiceOver drops list semantics once Tailwind removes the bullets. */}
              <ul role="list" className="text-sm text-gray-800 mt-1 space-y-0.5 list-disc list-inside">
                {summary.underfilled.map((s) => (
                  <li key={s.id}>
                    {t.rich("summary.shift", {
                      shift: s.label !== s.roleName ? `${s.roleName} (${s.label})` : s.roleName, date: day(new Date(s.date)), active: String(s.active), capacity: String(s.capacity), missing: String(s.missing),
                      state: () => <StaffingStateSuffix s={s} />, span: (chunks) => <span className="tabular-nums">{chunks}</span>,
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="reports-archive" className="space-y-2">
        <h2 id="reports-archive" className="text-base font-semibold text-gray-900">{t("archive.title")}</h2>
        <ul role="list" className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
          {row(`${base}/archive`, t("archive.name"), t("archive.hint"), undefined, "download")}
        </ul>
      </section>
    </div>
    </ViewTexts>
  )
}

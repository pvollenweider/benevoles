// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { colon } from "@/i18n/current"
import { useTranslations } from "next-intl"
import { getTranslations } from "next-intl/server"
import { leaderRoleNamesOf } from "@/lib/leader-scope"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { staffingSummary } from "@/lib/staffing"
import { belowMinimumSentence, staffingHeadline } from "@/lib/staffing-text"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { shiftDay, shiftHours, shiftName } from "@/lib/open-shifts"
import { assignedOnlyRoles } from "@/lib/role-assignment"
import { usesAvailability } from "@/lib/availability-assist"
import HelpLink from "@/components/admin/HelpLink"
import { Meter, ShiftLine, StaffingStateSuffix, staffingLinkClass } from "@/components/admin/StaffingShiftLine"
import SectorFilter from "@/components/admin/SectorFilter"
import { loadSectorFilter } from "@/lib/sector-filter-data"
import { sectorFilterAnnouncement, sectorFilterOptions, sectorFilterValue, withSectorFilter } from "@/lib/sector-filter"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("staffing"))("title") }
}

const linkClass = staffingLinkClass


/** « 2/5 » on screen, « 2 sur 5 » for screen readers. */
function Ratio({ active, capacity }: { active: number; capacity: number }) {
  const text = useTranslations("staffing")
  return <>{active}<span aria-hidden="true">/</span><span className="sr-only"> {text("outOf")} </span>{capacity}</>
}

function Group({ id, title, count, hint, children }: { id: string; title: string; count: number; hint?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={id} className="text-base font-semibold text-gray-900">
          {title}
          <span className="sr-only">{colon()}</span>
          <span className="ml-2 inline-block align-middle rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700 tabular-nums">{count}</span>
        </h2>
        {hint && <p className="text-sm text-gray-600 basis-full">{hint}</p>}
      </div>
      {/* role="list": Safari/VoiceOver drops list semantics once Tailwind removes the bullets. */}
      <ul role="list" className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">{children}</ul>
    </section>
  )
}

/** « Où manque-t-il encore du monde ? » (#394): the event's shifts grouped by what to do next. */
export default async function StaffingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ secteur?: string | string[] }> }) {
  const text = await getTranslations("staffing")
  const tSectors = await getTranslations("sectors")
  const tFinder = await getTranslations("findVolunteers")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  // The « Secteur » filter (#1170): the sector's postes only, read now; every figure below counts them alone.
  const sector = await loadSectorFilter(ctx.db, id, (await searchParams).secteur)
  if (!sector) notFound()

  const event = await ctx.db.event.findFirst({
    where: { id },
    select: {
      id: true, title: true, availabilityEnabled: true, availabilityAdoptedAt: true,
      shifts: {
        where: { status: { not: "cancelled" }, ...sector.shiftWhere },
        select: {
          id: true, roleName: true, sectorId: true, updatedAt: true, label: true, date: true, startTime: true, endTime: true, capacity: true, minVolunteers: true, status: true, assignedOnly: true,
          registrations: { where: { status: { in: [...LIVE_STATUSES] } }, select: { status: true } },
        },
      },
      sectorLeaders: { select: { roleName: true, sectorId: true } },
      sectors: { select: { id: true, archivedAt: true } },
    },
  })
  if (!event) notFound()

  const summary = staffingSummary(
    event.shifts.map((s) => ({
      id: s.id, roleName: s.roleName, label: s.label, date: s.date.toISOString().slice(0, 10),
      startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, minVolunteers: s.minVolunteers, closed: s.status === "closed",
      assignedOnly: s.assignedOnly,
      active: s.registrations.filter((r) => r.status === "active").length,
      waiting: s.registrations.filter((r) => r.status === "waiting" || r.status === "offered").length,
      requested: s.registrations.filter((r) => r.status === "requested").length,
    })),
    // A poste with its own leader or its sector's (#1169).
    leaderRoleNamesOf(event.sectorLeaders, event.shifts, event.sectors),
  )
  const base = `/admin/events/${event.id}`
  // Roles assigned by the organisation only (#1145) are never proposed to members: added by hand.
  const assignedOnly = assignedOnlyRoles(event.shifts)
  const t = summary.totals
  const nothingToDo = summary.emptyRoles.length === 0 && summary.underfilled.length === 0 && summary.waitlisted.length === 0

  return (
    <ViewTexts views={["sectors", "shareLink"]}>
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{text("title")}</h1>
        <HelpLink route="/admin/events/[id]/staffing" />
      </div>

      {sector.offered && (
        <SectorFilter options={sectorFilterOptions(tSectors, sector.sectors)} value={sectorFilterValue(sector.filter)} announcement={sectorFilterAnnouncement(tSectors, sector.filter, t.shifts, "shifts")} />
      )}

      {t.shifts === 0 && sector.filter.kind !== "all" ? (
        <p className="text-sm text-gray-700">{text("noneInSector")}</p>
      ) : t.shifts === 0 ? (
        <p className="text-sm text-gray-700">
          {text.rich("addShifts", { link: (chunks) => <Link href={`${base}/shifts`} className={linkClass}>{chunks}</Link> })}
        </p>
      ) : (
        <>
          {/* One line and one bar for the whole event: the figures are the content, the bar the glance. */}
          <section aria-labelledby="staffing-overview" className="bg-white border border-gray-200 rounded-xl px-5 py-4">
            <h2 id="staffing-overview" className="sr-only">{text("overview")}</h2>
            <p className="text-base text-gray-900">
              {text.rich("filled", { active: t.active, capacity: t.capacity, strong: (chunks) => <strong className="tabular-nums">{chunks}</strong>, span: (chunks) => <span className="tabular-nums">{chunks}</span> })}
              <span className="text-gray-600">{text("shifts", { count: t.shifts })}</span>
            </p>
            <Meter active={t.active} capacity={t.capacity} className="mt-2" />
            <p className="mt-2 text-sm text-gray-700">
              {staffingHeadline(text, t)}
              {belowMinimumSentence(text, summary.belowMinimum.length) && ` ${belowMinimumSentence(text, summary.belowMinimum.length)}`}
              {t.waiting > 0 && text("waiting", { count: t.waiting })}
              {t.requested > 0 && (
                <>
                  {" "}
                  {text.rich("requests", {
                    count: t.requested,
                    link: (chunks) => <Link href={withSectorFilter(`${base}/registrations?demandes=1`, sector.filter)} className={linkClass}>{chunks}</Link>,
                  })}
                </>
              )}
            </p>
          </section>

          {nothingToDo && (
            <p className="text-sm text-gray-700">{text("nothingToDo")}</p>
          )}

          {summary.emptyRoles.length > 0 && (
            <Group id="staffing-empty" title={text("empty.title")} count={summary.emptyRoles.length} hint={text("empty.hint")}>
              {summary.emptyRoles.map((r, i) => (
                <li key={r.roleName} className="px-4 py-3 text-sm grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-2 items-center">
                  <Link href={`${base}/shifts`} aria-describedby={`empty-${i}-detail`} className={linkClass}>
                    {r.roleName}
                    <span className="sr-only"> {text("empty.see")}</span>
                  </Link>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:justify-end">
                    <Meter active={0} capacity={r.capacity} className="w-full sm:w-24 shrink-0" />
                    <p id={`empty-${i}-detail`} className="text-gray-800 tabular-nums">{text.rich("empty.count", { shifts: r.shiftCount, count: r.capacity, strong: (chunks) => <strong>{chunks}</strong> })}</p>
                  </div>
                </li>
              ))}
            </Group>
          )}

          {summary.underfilled.length > 0 && (
            <div className="space-y-2">
            <Group id="staffing-underfilled" title={text("toFill.title")} count={summary.underfilled.length} hint={summary.usesMinimum
              ? text("toFill.hintMinimum")
              : text("toFill.hint")}>
              {summary.underfilled.map((s) => (
                <ShiftLine
                  key={s.id}
                  eventId={event.id}
                  group="underfilled"
                  s={s}
                  detail={<><strong><Ratio active={s.active} capacity={s.capacity} /></strong><StaffingStateSuffix s={s} />{s.requested ? text("requested", { count: s.requested }) : ""}{text("toFill.missing", { count: s.missing })}</>}
                  action={<span className="flex flex-wrap gap-x-4">{assignedOnly.has(s.roleName) ? (
                    <Link href={withSectorFilter(`${base}/registrations?shift=${encodeURIComponent(s.id)}`, sector.filter)} className={`inline-block py-3 sm:py-0.5 text-sm ${linkClass}`}>
                      {text.rich("toFill.add", { name: shiftName(s), date: shiftDay(s.date), time: shiftHours(tFinder, s), span: (chunks) => <span className="sr-only">{chunks}</span> })}
                    </Link>
                  ) : (
                    <Link href={`${base}/staffing/search?shift=${encodeURIComponent(s.id)}`} className={`inline-block py-3 sm:py-0.5 text-sm ${linkClass}`}>
                      {text.rich("toFill.find", { name: shiftName(s), date: shiftDay(s.date), time: shiftHours(tFinder, s), span: (chunks) => <span className="sr-only">{chunks}</span> })}
                    </Link>
                  )}
                  {/* Dated availability (#1146, lot B): who is free for this shift, to add by hand. */}
                  {usesAvailability(event) && (
                    <Link href={`${base}/availability/assign?shift=${encodeURIComponent(s.id)}`} className={`inline-block py-3 sm:py-0.5 text-sm ${linkClass}`}>
                      {text.rich("toFill.availability", { name: shiftName(s), date: shiftDay(s.date), time: shiftHours(tFinder, s), span: (chunks) => <span className="sr-only">{chunks}</span> })}
                    </Link>
                  )}</span>}
                />
              ))}
            </Group>
            {/* « Chercher des bénévoles » (#566): one shift from its line, several from here. */}
            <p className="text-sm">
              <Link href={`${base}/staffing/search`} className={linkClass}>{text("toFill.findSeveral")}</Link>
            </p>
            </div>
          )}

          {summary.waitlisted.length > 0 && (
            <Group id="staffing-waitlist" title={text("waitlist.title")} count={summary.waitlisted.length} hint={text("waitlist.hint")}>
              {summary.waitlisted.map((s) => (
                <ShiftLine key={s.id} eventId={event.id} group="waitlist" s={s} detail={<><strong><Ratio active={s.active} capacity={s.capacity} /></strong><StaffingStateSuffix s={s} /> {text("waitlist.count", { count: s.waiting })}</>} />
              ))}
            </Group>
          )}

          {summary.rolesWithoutLeader.length > 0 && (
            <Group
              id="staffing-leaders"
              title={text("leaders.title")}
              count={summary.rolesWithoutLeader.length}
              hint={summary.usesLeaders ? undefined : text("leaders.hint")}
            >
              {summary.rolesWithoutLeader.map((r) => (
                <li key={r} className="px-4 py-3 text-sm">
                  <Link href={`${base}/sector-leaders`} className={linkClass}>
                    {r}
                    <span className="sr-only"> {text("leaders.add")}</span>
                  </Link>
                </li>
              ))}
            </Group>
          )}

          {summary.full.length > 0 && (
            <Group id="staffing-full" title={text("full.title")} count={summary.full.length} hint={summary.waitlisted.length > 0 ? text("full.hint") : undefined}>
              {summary.full.map((s) => (
                <ShiftLine key={s.id} eventId={event.id} group="full" s={s} detail={<><Ratio active={s.active} capacity={s.capacity} />{s.requested ? text("requested", { count: s.requested }) : ""}</>} />
              ))}
            </Group>
          )}
        </>
      )}
    </div>
    </ViewTexts>
  )
}

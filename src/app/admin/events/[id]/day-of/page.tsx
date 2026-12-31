// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import { isVolunteering, volunteeringOnly } from "@/lib/event-kind"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { formatShortDate } from "@/lib/utils"
import { isEventDay } from "@/lib/day-of"
import { hasLevel } from "@/lib/permissions"
import { listEventFrontDeskAccesses } from "@/lib/front-desk-access"
import FrontDeskAccessPanel from "@/components/admin/FrontDeskAccessPanel"
import { loadDayOf } from "@/lib/day-of-load"
import TeamNotesPanel from "@/components/admin/TeamNotesPanel"
import { loadAdminTeamNotes, noteablePostes } from "@/lib/team-notes-server"
import TeamShiftTaskLists from "@/components/admin/TeamShiftTaskLists"
import DayOfBoard from "@/components/admin/DayOfBoard"
import HelpLink from "@/components/admin/HelpLink"
import { statusBoxClass } from "@/lib/status-message"
import SectorFilter from "@/components/admin/SectorFilter"
import { loadSectorFilter } from "@/lib/sector-filter-data"
import { sectorFilterAnnouncement, sectorFilterOptions, sectorFilterValue, withSectorFilter } from "@/lib/sector-filter"
import ViewTexts from "@/i18n/ViewTexts"
import { activeSectors } from "@/lib/sectors"

export const dynamic = "force-dynamic"

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dayOf"))("title") }
}

const navLinkClass =
  "inline-flex items-center min-h-11 px-4 rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * « Jour J » (#561): what the coordinator needs on site, on a phone. Shifts running now and in
 * the next hours, who is expected and who has arrived, one tap to mark someone present. Only the
 * name, the shift, the state and the phone: no email, answers or notes.
 */
export default async function DayOfPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ secteur?: string | string[] }> }) {
  const t = await getTranslations("dayOf")
  const tSectors = await getTranslations("sectors")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  const now = new Date()
  // The « Secteur » filter (#1170): the sector's postes only, on this read and on every poll.
  const sector = await loadSectorFilter(ctx.db, id, (await searchParams).secteur)
  if (!sector) notFound()
  const loaded = await loadDayOf(ctx.db, id, now, sector.shiftWhere, { outsideVolunteering: true })
  if (!loaded) notFound()
  const { event, timeZone, board, today, refreshedAt } = loaded
  // The « Ajouter un besoin » form offers the event's existing postes (#1304): a typed one joins it.
  const roleRows = await ctx.db.shift.findMany({
    where: { eventId: id, status: { not: "cancelled" } },
    select: { roleName: true },
    distinct: ["roleName"],
    orderBy: { roleName: "asc" },
  })
  const base = `/admin/events/${event.id}`
  // Notes between teams (#1928): shown while the setting is on, and as long as some are left to delete.
  const [notesSetting, teamNotes, postes] = await Promise.all([
    ctx.db.event.findFirst({ where: { id }, select: { kind: true, teamNotesEnabled: true, organization: { select: { name: true } } } }),
    loadAdminTeamNotes(ctx.db, id, sector.shiftWhere, now),
    noteablePostes(ctx.db, id, sector.shiftWhere, now),
  ])
  // An activity (#2049): no tasks, and no notes beyond those left to delete.
  const volunteering = !!notesSetting && isVolunteering(notesSetting)
  const notesOn = !!notesSetting && volunteeringOnly(notesSetting, notesSetting.teamNotesEnabled)
  const sectorValue = sectorFilterValue(sector.filter)
  const eventDay = isEventDay({ startDate: event.startDate.toISOString(), endDate: event.endDate.toISOString() }, now, timeZone)
  // « Accès accueil » (#1142): owners only, at the bottom of the page. Organisers see the page as before.
  const owner = hasLevel(ctx.session.user?.role, "owner")
  const frontDeskAccesses = owner ? await listEventFrontDeskAccesses(ctx.db, ctx.organizationId, id, now) : []

  return (
    <ViewTexts views={["addNeed", "dayOf", "findVolunteers", "frontDesk", "sectors", "staffingState"]}>
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <HelpLink route="/admin/events/[id]/day-of" />
      </div>

      {!eventDay && (
        <p className={`${statusBoxClass("info")} px-4 py-3`}>
          {formatShortDate(event.startDate) === formatShortDate(event.endDate)
            ? t("notToday.oneDay", { date: formatShortDate(event.startDate) })
            : t("notToday.severalDays", { start: formatShortDate(event.startDate), end: formatShortDate(event.endDate) })}
        </p>
      )}

      {sector.offered && (
        <SectorFilter
          options={sectorFilterOptions(tSectors, sector.sectors)}
          value={sectorValue}
          announcement={sectorFilterAnnouncement(tSectors, sector.filter, board.inProgress.concat(board.upcoming).reduce((n, g) => n + g.shifts.length, 0), "currentShifts")}
        />
      )}

      {/* Keyed by the sector: the board's marks, search and polling restart on the sector's shifts. */}
      <DayOfBoard
        key={sectorValue}
        eventId={event.id}
        board={board}
        today={today}
        refreshedAt={refreshedAt}
        sector={sectorValue}
        roles={roleRows.map((r) => r.roleName)}
        timeZone={timeZone}
        registrationWindow={{
          publicStatus: event.publicStatus,
          registrationsOpen: event.registrationsOpen,
          registrationOpensAt: event.registrationOpensAt?.toISOString() ?? null,
          registrationClosesAt: event.registrationClosesAt?.toISOString() ?? null,
        }}
        overlapsAllowed={event.overlapsAllowed}
        eventDays={{ start: event.startDate.toISOString().slice(0, 10), end: event.endDate.toISOString().slice(0, 10) }}
        activeSectorIds={activeSectors(sector.sectors).map((s) => s.id)}
      />

      {/* Tasks of the postes (#1928): nothing on the page while no shift has some to tick. */}
      {volunteering && <TeamShiftTaskLists key={`tasks-${sectorValue}`} url={withSectorFilter(`/api/admin/events/${event.id}/tasks`, sector.filter)} timeZone={timeZone} />}

      {(notesOn || teamNotes.length > 0) && (
        <TeamNotesPanel eventId={event.id} orgName={notesSetting?.organization.name ?? ""} initialNotes={teamNotes} timeZone={timeZone} postes={notesOn ? postes : null} />
      )}

      {owner && <FrontDeskAccessPanel eventId={event.id} initialAccesses={frontDeskAccesses} />}

      <nav aria-labelledby="dayof-more" className="border-t border-gray-200 pt-4 space-y-2">
        <h2 id="dayof-more" className="text-sm font-semibold text-gray-700">{t("otherPages")}</h2>
        <ul role="list" className="flex flex-wrap gap-2">
          <li><Link href={withSectorFilter(`${base}/registrations`, sector.filter)} className={navLinkClass}>{t("registrations")}</Link></li>
          <li><Link href={withSectorFilter(`${base}/staffing`, sector.filter)} className={navLinkClass}>{t("staffing")}</Link></li>
          <li><Link href={`${base}/message`} className={navLinkClass}>{t("write")}</Link></li>
        </ul>
      </nav>
    </div>
    </ViewTexts>
  )
}

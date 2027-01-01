import { getLocale, getTranslations } from "next-intl/server"
import { isVolunteering, volunteeringOnly } from "@/lib/event-kind"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { VOLUNTEER_ADMIN_SELECT } from "@/lib/admin-row-selects"
import Link from "next/link"
import RegistrationsManager from "@/components/admin/RegistrationsManager"
import { workloadModeOf } from "@/lib/workload-view"
import { parsePersonalLimits } from "@/lib/workload-personal"
import { leaderKeySet, isSectorLeader } from "@/lib/sector-leaders"
import { SEARCH_MAX_LENGTH } from "@/lib/admin-search"
import { orgTimeZone } from "@/lib/time-zone"
import { answersByVolunteer } from "@/lib/event-questions"
import { BOOKED_STATUSES } from "@/lib/registration-capacity"
import { confirmationDeadlineLabel } from "@/lib/signup-confirmation"
import { registrationsSummary, charterAcceptanceLabel } from "@/lib/registration-sentences"
import { charterTextsInUse } from "@/lib/volunteer-charter"
import { hashCharterText } from "@/lib/charter-hash"
import HelpLink from "@/components/admin/HelpLink"
import RecentCancellations from "@/components/admin/registrations/RecentCancellations"
import { loadRecentCancellations } from "@/lib/recent-cancellations-data"
import SectorFilter from "@/components/admin/SectorFilter"
import ShiftSwapsPanel from "@/components/admin/registrations/ShiftSwapsPanel"
import SeriesHandoversPanel from "@/components/admin/registrations/SeriesHandoversPanel"
import { loadOrganiserHandovers } from "@/lib/series-handover-admin"
import { localDay } from "@/lib/day-of"
import { loadOrganiserSwaps } from "@/lib/shift-swap-data"
import { loadSectorFilter } from "@/lib/sector-filter-data"
import { createHash } from "node:crypto"
import AdminSeriesSection from "@/components/admin/registrations/AdminSeriesSection"
import { adminSeriesView } from "@/lib/registration-series-admin"
import { rhythmIn } from "@/lib/rhythm-texts"
import { sectorFilterAnnouncement, sectorFilterOptions, sectorFilterValue, withSectorFilter } from "@/lib/sector-filter"
import { compareCodeUnits } from "@/lib/sort-order"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("registrationList"))("title") }
}

export default async function RegistrationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ shift?: string; q?: string | string[]; demandes?: string; lien?: string; secteur?: string | string[] }>
}) {
  const t = await getTranslations("registrationList")
  const tSectors = await getTranslations("sectors")
  const tCommon = await getTranslations("common")
  const tRhythm = await getTranslations("rhythm")
  const rhythm = rhythmIn((key, values) => tRhythm(key, values as never), await getLocale())
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db } = ctx

  const { id } = await params
  const { shift: shiftParam, q, demandes, lien, secteur } = await searchParams
  const initialSearch = (Array.isArray(q) ? q[0] : q)?.slice(0, SEARCH_MAX_LENGTH).trim() || undefined
  // The « Secteur » filter (#1170): the shifts and registrations of the sector's postes only, read now.
  const sector = await loadSectorFilter(db, id, secteur)
  if (!sector) notFound()

  const event = await db.event.findFirst({
    where: { id },
    include: {
      shifts: {
        where: { status: { not: "cancelled" }, ...sector.shiftWhere },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
      },
      registrations: {
        where: { status: { in: [...BOOKED_STATUSES] }, ...sector.registrationWhere },
        include: { volunteer: { select: VOLUNTEER_ADMIN_SELECT }, shift: true, signupConfirmation: { select: { expiresAt: true } } },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      },
      sectorLeaders: { select: { roleName: true, email: true } },
      // Share links per group (#947), for the « Par lien de groupe » filter.
      groupLinks: { orderBy: { createdAt: "asc" }, select: { id: true, name: true } },
      organization: { select: { timeZone: true, volunteerCharter: true, hasOrgInsurance: true } },
      // Answers to the custom questions (#483), shown on each registration row.
      questions: { orderBy: [{ archivedAt: "asc" }, { position: "asc" }], select: { label: true, archivedAt: true, answers: { select: { volunteerId: true, values: true } } } },
    },
  })

  if (!event) notFound()
  // Workload (#465, #1171): the #465 warnings, or the event's protection.
  const workloadMode = workloadModeOf(event, orgTimeZone(event.organization))
  // Place names (#1171, lot 2), for the travel findings of the rows and of the add form.
  // Personal workload limits (#1171, lot 2), for the rows' findings (organisers only).
  // Shift swaps (#1174, beta): shown once the event allows them, or while it has some to show.
  // These reads are independent and run together (#1862).
  // Series handovers (#1923, beta): shown while the event has some; the approval email links here.
  const now = new Date()
  const [limitRows, placeRows, swaps, cancellations, handovers] = await Promise.all([
    db.eventVolunteerLimit.findMany({ where: { eventId: event.id }, select: { volunteerId: true, values: true } }),
    db.eventPlace.findMany({ where: { eventId: event.id }, select: { id: true, name: true } }),
    loadOrganiserSwaps(db, id),
    loadRecentCancellations(tCommon, db, id, orgTimeZone(event.organization), now, sector.shiftWhere),
    loadOrganiserHandovers(db, id, now),
  ])
  const personalLimits = Object.fromEntries(limitRows
    .flatMap((l) => { const p = parsePersonalLimits(l.values); return p ? [[l.volunteerId, p]] : [] }))
  const placeNames = new Map(placeRows.map((p) => [p.id, p.name]))
  // The text a volunteer signing up now would accept (#569), to tell it apart from an older one.
  const currentCharterHashes = charterTextsInUse(event.organization.volunteerCharter, event.organization.hasOrgInsurance).map(hashCharterText)
  const showSwaps = !!swaps && (swaps.shiftSwapsEnabled || swaps.requests.length > 0)
  // `?shift=` of a shift outside the sector is ignored: the list then opens on the whole sector.
  const initialShiftFilter = shiftParam && event.shifts.some((s) => s.id === shiftParam) ? shiftParam : undefined
  const sectorValue = sectorFilterValue(sector.filter)

  // Count active registrations per shift from the already-loaded list
  const regCountByShift = event.registrations.reduce<Record<string, number>>((acc, r) => {
    acc[r.shift.id] = (acc[r.shift.id] ?? 0) + 1
    return acc
  }, {})

  // Flags a row as "Responsable" of its own shift's role, so the registrations list can show
  // who's already a sector leader without a second round trip from the client.
  const leaderKeys = leaderKeySet(event.sectorLeaders)
  // Series (#1921): the section, and the rhythm of each row's live series for its badge.
  const seriesView = await adminSeriesView(db, id, orgTimeZone(event.organization), new Date())
  const seriesRhythmById = new Map((seriesView?.series ?? []).map((s) => [s.id, rhythm(s.pattern)]))
  // The list keeps its rows in client state: remounted when the page's rows changed (a series
  // started or stopped from the section above), never otherwise, so its filters stay.
  const rowsKey = createHash("sha1")
    .update(event.registrations.map((r) => `${r.id}:${r.status}:${r.seriesId ?? ""}`).join("|"))
    // A series stopped with its dates kept changes no row: its badges go with it.
    .update(`#${[...seriesRhythmById.keys()].sort(compareCodeUnits).join("|")}`)
    .digest("hex").slice(0, 12)

  return (
    <ViewTexts views={["availabilityFit", "common", "manualAdd", "organiserSeries", "registrationConfirmations", "registrationDecisions", "registrationList", "rhythm", "sectors", "shiftOverride", "swapApprovals", "workload"]}>
    <div className="space-y-6">
      <div>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
          <a
            href={withSectorFilter(`/api/admin/events/${id}/export/attendance`, sector.filter)}
            className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {t("export")}
          </a>
        </div>
        <HelpLink route="/admin/events/[id]/registrations" />
        <p className="text-sm text-gray-500">
          {registrationsSummary(t, {
            active: event.registrations.filter(r => r.status === "active").length,
            waiting: event.registrations.filter(r => r.status === "waiting" || r.status === "offered").length,
            requested: event.registrations.filter(r => r.status === "requested").length,
            unconfirmed: event.registrations.filter(r => r.status === "unconfirmed").length,
          })}
        </p>
      </div>

      {sector.offered && (
        <SectorFilter
          options={sectorFilterOptions(tSectors, sector.sectors)}
          value={sectorValue}
          announcement={sectorFilterAnnouncement(tSectors, sector.filter, event.registrations.length, "registrations")}
          hint={t("exportHint")}
          // A shift chosen before may not be in the new sector: the list opens on the whole sector.
          clear={["shift"]}
        />
      )}

      {workloadMode.kind === "incomplete" && (
        <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-800">
          {t.rich("limitsIncomplete", { strong: (chunks) => <strong>{chunks}</strong>, link: (chunks) => <Link href={`/admin/events/${id}/edit#protection-charge`} className="font-medium underline underline-offset-2 hover:text-red-950 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{chunks}</Link> })}
        </p>
      )}

      {seriesView && <AdminSeriesSection eventId={id} initial={seriesView} />}

      {/* Keyed by the sector: its client state (filters, selection) restarts from the sector's rows. */}
      <RegistrationsManager
        key={`${sectorValue}|${rowsKey}`}
        eventId={id}
        timeZone={orgTimeZone(event.organization)}
        workloadMode={workloadMode}
        volunteering={isVolunteering(event)}
        personalLimits={personalLimits}
        organizerEmail={ctx.session.user?.email ?? null}
        answersByVolunteer={answersByVolunteer(event.questions)}
        initialShiftFilter={initialShiftFilter}
        initialSearch={initialSearch}
        initialRequestsOnly={demandes === "1"}
        groupLinks={event.groupLinks}
        availability={event.availabilityEnabled || !!event.availabilityAdoptedAt}
        eventOverlapsAllowed={event.overlapsAllowed}
        sectorFilter={sectorValue ? { value: sectorValue, label: sectorFilterOptions(tSectors, sector.sectors).find((o) => o.value === sectorValue)?.label ?? "" } : null}
        initialGroupFilter={lien && (lien === "none" || event.groupLinks.some((l) => l.id === lien)) ? lien : ""}
        initialRegistrations={event.registrations.map((r) => ({
          id: r.id,
          status: r.status,
          source: r.source,
          comment: r.comment,
          phone: r.phone,
          groupLinkId: r.groupLinkId,
          createdAt: r.createdAt.toISOString(),
          waitingPosition: r.waitingPosition,
          // A provisional place (#1253): the organizer sees it apart from the confirmed rows, with
          // the deadline its email gave.
          confirmationDeadline: r.status === "unconfirmed" && r.signupConfirmation
            ? confirmationDeadlineLabel(tCommon, r.signupConfirmation.expiresAt, orgTimeZone(event.organization))
            : null,
          checkedInAt: r.checkedInAt?.toISOString() ?? null,
          attendanceStatus: r.attendanceStatus ?? null,
          outsideVolunteering: volunteeringOnly(event, r.outsideVolunteering),
          charterAcceptance: r.charterAcceptedAt
            ? charterAcceptanceLabel(t, { acceptedAt: r.charterAcceptedAt, hash: r.charterAcceptedHash, currentHashes: currentCharterHashes, timeZone: orgTimeZone(event.organization) })
            : null,
          volunteer: r.volunteer,
          isLeader: isSectorLeader(leaderKeys, r.shift.roleName, r.volunteer.email),
          series: (r.seriesId && seriesRhythmById.get(r.seriesId)) || null,
          shift: {
            id: r.shift.id,
            roleName: r.shift.roleName,
            label: r.shift.label,
            date: r.shift.date.toISOString().split("T")[0],
            startTime: r.shift.startTime,
            endTime: r.shift.endTime,
            capacity: r.shift.capacity,
            registrationCount: regCountByShift[r.shift.id] ?? 0,
            overlapAllowed: r.shift.overlapAllowed,
            // Read by the workload check of the rows and of the add form (#1171, meals).
            mealOnTheGo: r.shift.mealOnTheGo,
            placeId: r.shift.placeId,
            placeName: placeNames.get(r.shift.placeId ?? "") ?? null,
          },
        }))}
        shifts={event.shifts.map((s) => ({
          id: s.id,
          roleName: s.roleName,
          label: s.label,
          date: s.date.toISOString().split("T")[0],
          startTime: s.startTime,
          endTime: s.endTime,
          capacity: s.capacity,
          registrationCount: regCountByShift[s.id] ?? 0,
          // A cumulable role (#986): no overlap warning when adding someone by hand.
          overlapAllowed: s.overlapAllowed,
          mealOnTheGo: s.mealOnTheGo,
          placeId: s.placeId,
          placeName: placeNames.get(s.placeId ?? "") ?? null,
        }))}
      />

      {showSwaps && <ShiftSwapsPanel eventId={id} requests={swaps!.requests} timeZone={orgTimeZone(event.organization)} availability={event.availabilityEnabled || !!event.availabilityAdoptedAt} />}

      {handovers && handovers.length > 0 && <SeriesHandoversPanel eventId={id} handovers={handovers} today={localDay(now, orgTimeZone(event.organization))} />}

      <RecentCancellations rows={cancellations} eventId={id} availability={event.availabilityEnabled || !!event.availabilityAdoptedAt} />
    </div>
    </ViewTexts>
  )
}

import { getTranslations } from "next-intl/server"
import { isVolunteering } from "@/lib/event-kind"
import { readEventTaskLists } from "@/lib/poste-tasks-server"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { getOrgContext } from "@/lib/auth-guard"
import ShiftsManager from "@/components/admin/ShiftsManager"
import WizardSteps from "@/components/admin/WizardSteps"
import HelpLink from "@/components/admin/HelpLink"
import { defaultHolidayCalendar } from "@/lib/shift-recurrence"
import { orgTimeZone } from "@/lib/time-zone"
import { localDay } from "@/lib/day-of"
import { sectorsManaged } from "@/lib/sectors"
import { canAdoptBeta } from "@/lib/beta-access"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shiftList"))("title") }
}

export default async function ShiftsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ wizard?: string }> }) {
  const t = await getTranslations("shiftList")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db } = ctx

  const { id } = await params
  const { wizard } = await searchParams

  const event = await db.event.findFirst({
    where: { id },
    include: {
      organization: { select: { timeZone: true } },
      shiftRecurrences: { orderBy: { createdAt: "asc" } },
      sectors: { select: { id: true, name: true, displayOrder: true, archivedAt: true }, orderBy: { displayOrder: "asc" } },
      places: { select: { id: true, name: true, displayOrder: true, archivedAt: true }, orderBy: { displayOrder: "asc" } },
      shifts: {
        // Only counted: the rows (and their link token) never go to the browser (#1009). A
        // provisional place (#1253) is shown apart from the confirmed ones in the planning.
        include: { registrations: { where: { status: { in: ["active", "unconfirmed"] } }, select: { id: true, status: true } } },
        orderBy: [{ date: "asc" }, { displayOrder: "asc" }, { startTime: "asc" }],
      },
      // The condition of a poste's access (#962) is picked among the event's choice questions.
      questions: {
        where: { archivedAt: null },
        orderBy: { position: "asc" },
        select: { id: true, label: true, type: true, options: true, parentId: true, displayScope: true },
      },
    },
  })

  if (!event) notFound()
  // Tasks, places and « Repas sur le pouce » are for volunteering only (#2049).
  const volunteering = isVolunteering(event)
  const initialTasks = volunteering ? await readEventTaskLists(db, id) : null

  type Show = { name: string; date: string; startTime: string; endTime: string }
  const showSchedule = (event.showSchedule as Show[]) ?? []

  const shiftCount = event.shifts.filter((s) => s.status !== "cancelled").length
  // « Repas sur le pouce possible » (#1171, lot 2): offered where the workload protection can be
  // used (as its card is), so pages of other organisations do not change.
  const mealOnTheGoShown = volunteering && (event.workloadProtectionEnabled || await canAdoptBeta(event.organizationId, "workloadProtection"))

  return (
    <ViewTexts views={["common", "mapPosition", "places", "planningConfirmations", "posteSettings", "rhythm", "sectors", "shareLink", "shiftEditor", "shiftFields", "shiftList", "shiftRepeat", "shiftSeries", "shiftTimeline", "staffingState"]}>
    <div className="space-y-6">
      {wizard && <WizardSteps current={2} eventId={id} />}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
          <HelpLink route="/admin/events/[id]/shifts" />
        </div>
        {wizard && (
          <div className="text-right">
            <Link
              href={`/admin/events/${id}/review`}
              className="inline-block bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {t("toReview")}
            </Link>
            {shiftCount === 0 && <p className="text-sm text-gray-700 mt-1">{t("noneYet")}</p>}
          </div>
        )}
      </div>
      <ShiftsManager
        eventId={id}
        eventStartDate={event.startDate.toISOString().split("T")[0]}
        eventEndDate={event.endDate.toISOString().split("T")[0]}
        showSchedule={showSchedule}
        defaultHolidays={defaultHolidayCalendar(orgTimeZone(event.organization))}
        today={localDay(new Date(), orgTimeZone(event.organization))}
        // Sectors (#1147): only for an event with the option on or adopted; otherwise nothing changes.
        initialSectors={sectorsManaged(event) ? {
          enabled: event.sectorsEnabled,
          adoptedAt: event.sectorsAdoptedAt?.toISOString() ?? null,
          sectors: event.sectors.map((s) => ({ ...s, archivedAt: s.archivedAt?.toISOString() ?? null })),
        } : null}
        mealOnTheGoShown={mealOnTheGoShown}
        initialPlaces={mealOnTheGoShown ? event.places.map((p) => ({ ...p, archivedAt: p.archivedAt?.toISOString() ?? null })) : null}
        initialRecurrences={event.shiftRecurrences.map((r) => ({ ...r, fromDate: r.fromDate.toISOString().slice(0, 10), untilDate: r.untilDate.toISOString().slice(0, 10) }))}
        questions={event.questions}
        overlapsAllowed={event.overlapsAllowed}
        initialTasks={initialTasks}
        initialShifts={event.shifts.map(({ registrations, ...s }) => ({
          ...s,
          date: s.date.toISOString().split("T")[0],
          registrationCount: registrations.length,
          pendingConfirmationCount: registrations.filter((r) => r.status === "unconfirmed").length,
        }))}
      />
    </div>
    </ViewTexts>
  )
}

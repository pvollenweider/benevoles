import { getTranslations } from "next-intl/server"
import { eventKindOf, isVolunteering } from "@/lib/event-kind"
import { notFound, redirect } from "next/navigation"
import { openWeeksFormFrom } from "@/lib/open-weeks-form"
import { utcToLocalInput } from "@/lib/registration-window"
import { orgTimeZone } from "@/lib/time-zone"
import { cancelDeadlineFormFrom } from "@/lib/cancel-deadline"
import { getOrgContext } from "@/lib/auth-guard"
import EventForm from "@/components/admin/EventForm"
import { shiftViewSetting } from "@/lib/shift-view"
import type { Metadata } from "next"
import Link from "next/link"
import WizardSteps from "@/components/admin/WizardSteps"
import HelpLink from "@/components/admin/HelpLink"
import DeleteEventSection from "@/components/admin/DeleteEventSection"
import FocusTargetHeading from "@/components/admin/event-nav/FocusTargetHeading"
import { hasLevel } from "@/lib/permissions"
import { DELETE_SECTION_ID } from "@/lib/event-nav"
import EventSectorsOption from "@/components/admin/EventSectorsOption"
import EventShiftSwapsOption from "@/components/admin/EventShiftSwapsOption"
import EventWorkloadPolicyCard from "@/components/admin/EventWorkloadPolicyCard"
import EventKindOption from "@/components/admin/EventKindOption"
import EventAvailabilityOption from "@/components/admin/EventAvailabilityOption"
import { loadAvailabilityOption } from "@/lib/event-availability-server"
import { loadWorkloadPolicyState } from "@/lib/workload-policy-data"
import { canAdoptBeta } from "@/lib/beta-access"
import { eveReminderGap, parseSeriesReminderMode } from "@/lib/series-reminders"
import { parseNotificationSettings } from "@/lib/notification-settings"
import { sectorsAdopted, sectorsOptionOffered } from "@/lib/sectors"
import ViewTexts from "@/i18n/ViewTexts"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { associationLanguages, defaultLanguageOf, offeredLanguages } from "@/i18n/offered-languages"
import EventLanguageOption from "@/components/admin/EventLanguageOption"

export const dynamic = "force-dynamic"
export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("eventSettings"))("title") })

export default async function EditEventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ wizard?: string }> }) {
  const t = await getTranslations("eventSettings")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db } = ctx

  const { id } = await params
  const { wizard } = await searchParams

  const event = await db.event.findFirst({ where: { id }, include: {
    organization: { select: { timeZone: true, notificationSettings: true } },
    _count: { select: { shiftRecurrences: true } },
    // Whether « la veille » would send anything (#1933).
    reminderRules: { select: { id: true, unit: true, value: true, enabled: true, archivedAt: true } },
  } })
  if (!event) notFound()
  // Settings only volunteering has (#2049): kept, not shown, on an activity.
  const volunteering = isVolunteering(event)
  const timeZone = orgTimeZone(event.organization)
  // Sectors (#1147): offered while the organisation can adopt them, or once the event has them.
  // The gate is read only for an event that has neither.
  const sectorsOffered = sectorsOptionOffered(event, event.sectorsEnabled || sectorsAdopted(event) || await canAdoptBeta(event.organizationId, "sectors"))

  // Shift swaps (#1174, beta): offered while the organisation can adopt them, or once the event has them.
  const swapsOffered = event.shiftSwapsEnabled || await canAdoptBeta(event.organizationId, "shiftSwaps")
  // Breaks and workload protection (#1171, beta): offered while it can be adopted, or once the event has it.
  const workload = await loadWorkloadPolicyState(db, event.organizationId, event.id)
  // Dated availability (#1146, beta): offered while it can be adopted, or once the event has it.
  const availability = await loadAvailabilityOption(db, event.organizationId, event.id)

  // Everything that permanent deletion would erase (all statuses, cancelled shifts included),
  // only counted for an archived event.
  const isArchived = event.publicStatus === "archived"
  const [shiftTotal, registrationTotal, invitationTotal] = isArchived && !wizard
    ? await Promise.all([
        db.shift.count({ where: { eventId: id } }),
        db.registration.count({ where: { eventId: id } }),
        db.memberInvite.count({ where: { eventId: id } }),
      ])
    : [0, 0, 0]

  // The languages there are besides French (#1981).
  const languages = offeredLanguages({ id: event.organizationId })

  const initialData = {
    id: event.id,
    title: event.title,
    description: event.description ?? "",
    location: event.location ?? "",
    startDate: event.startDate.toISOString().split("T")[0],
    endDate: event.endDate.toISOString().split("T")[0],
    publicInstructions: event.publicInstructions ?? "",
    confirmationMessage: event.confirmationMessage ?? "",
    reminderMessage: event.reminderMessage ?? "",
    requirePhone: event.requirePhone,
    requireEmailConfirmation: event.requireEmailConfirmation,
    shiftRosterEnabled: event.shiftRosterEnabled,
    remindersEnabled: event.remindersEnabled,
    publicStatus: event.publicStatus as "draft" | "published" | "archived",
    isListed: event.isListed,
    registrationsOpen: event.registrationsOpen,
    registrationOpensAt: utcToLocalInput(event.registrationOpensAt, timeZone),
    registrationClosesAt: utcToLocalInput(event.registrationClosesAt, timeZone),
    openWeeks: openWeeksFormFrom(event.openWeeksAhead),
    seriesReminderDefault: parseSeriesReminderMode(event.seriesReminderDefault) ?? "none",
    minimumAlertDays: event.minimumAlertDays,
    teamNotesEnabled: event.teamNotesEnabled,
    replacementCallsEnabled: event.replacementCallsEnabled,
    accentColorKey: event.accentColorKey,
    publicShiftView: shiftViewSetting(event.publicShiftView),
    overlapsAllowed: event.overlapsAllowed,
    latitude: event.latitude,
    longitude: event.longitude,
    dayContactName: event.dayContactName ?? "",
    dayContactPhone: event.dayContactPhone ?? "",
    cancelDeadline: cancelDeadlineFormFrom(event),
    showSchedule: (event.showSchedule ?? []) as Array<{ name: string; date: string; startTime: string; endTime: string }>,
  }

  return (
    <ViewTexts views={["availabilityCollection", "eventConfirmations", "eventForm", "eventSettings", "mapPosition", "sectors", "workloadProtection"]}>
    <div className="max-w-2xl space-y-6">
      {wizard && <WizardSteps current={1} eventId={id} />}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
          <HelpLink route="/admin/events/[id]/edit" />
        </div>
        {wizard && (
          <Link
            href={`/admin/events/${id}/shifts?wizard=1`}
            className="inline-block bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {t("continue")}
          </Link>
        )}
      </div>
      <EventForm volunteering={volunteering} initialData={initialData} timeZone={timeZone} hasRepeatedShifts={(event._count?.shiftRecurrences ?? 0) > 0}
        seriesEveGap={eveReminderGap(event.reminderRules, parseNotificationSettings(event.organization.notificationSettings).reminders.j1)} />
      <EventKindOption eventId={event.id} initialKind={eventKindOf(event.kind)} />
      {languages.length > 0 && <EventLanguageOption eventId={event.id} initialLanguage={event.language} usual={defaultLanguageOf(associationLanguages({ id: event.organizationId }))} offered={[DEFAULT_LOCALE, ...languages]} />}
      {swapsOffered && <EventShiftSwapsOption eventId={event.id} initialEnabled={event.shiftSwapsEnabled} initialApproval={event.shiftSwapsApproval} />}
      {volunteering && workload?.adoptable && (
        <EventWorkloadPolicyCard
          eventId={event.id}
          initialEnabled={workload.enabled}
          initialValues={workload.values}
          initialIncomplete={workload.incomplete}
          initialFindings={workload.findings}
          timeZone={workload.timeZone}
          horizon={workload.horizon}
          placesInfo={{ shiftsWithoutPlace: workload.shiftsWithoutPlace, activePlaces: workload.activePlaces }}
          peopleWithoutBirthDate={workload.peopleWithoutBirthDate}
        />
      )}
      {availability && <EventAvailabilityOption eventId={event.id} initial={availability} />}
      {sectorsOffered && <EventSectorsOption eventId={event.id} initialEnabled={event.sectorsEnabled} adopted={sectorsAdopted(event)} initialPublicGrouping={event.publicSectorGrouping} />}
      {!wizard && (
        <section aria-labelledby={DELETE_SECTION_ID} className="border-t border-gray-200 pt-6 space-y-3">
          <FocusTargetHeading id={DELETE_SECTION_ID} className="text-base font-semibold text-gray-900">{t("deletion.title")}</FocusTargetHeading>
          {!hasLevel(ctx.session.user?.role, "owner") ? (
            // Permanent deletion is for owners (#469); the route refuses it too.
            <p className="text-sm text-gray-700">{t("deletion.ownerOnly")}</p>
          ) : isArchived ? (
            <DeleteEventSection
              eventId={event.id}
              title={event.title}
              counts={{ shifts: shiftTotal, registrations: registrationTotal, invitations: invitationTotal }}
              exportUrl={`/api/admin/events/${event.id}/export/pdf`}
            />
          ) : (
            <p className="text-sm text-gray-700">{t("deletion.archiveFirst")}</p>
          )}
        </section>
      )}
    </div>
    </ViewTexts>
  )
}

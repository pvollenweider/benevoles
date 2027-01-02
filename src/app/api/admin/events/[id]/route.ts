// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { civilDateSchema, shiftsOutsidePeriodError } from "@/lib/civil-date-schema"
import { serverTexts } from "@/i18n/answers"
import { MINIMUM_ALERT_MAX_DAYS, MINIMUM_ALERT_MIN_DAYS } from "@/lib/minimum-alert"
import { SERIES_REMINDER_CHOICES } from "@/lib/series-reminders"
import { canPublish } from "@/lib/org-approval"
import { NextResponse } from "next/server"
import { localDateTimeToUtc, orgTimeZone } from "@/lib/time-zone"
import { isValidWindow, localInputToUtc, OPEN_WEEKS_MAX, OPEN_WEEKS_MIN } from "@/lib/registration-window"
import { lockWorkloadExclusive } from "@/lib/workload-guard"
import { isOrderedPeriod } from "@/lib/civil-date"
import { isCoordinatePair } from "@/lib/map-link"
import { ACCENT_KEYS } from "@/lib/event-accent"
import { SHIFT_VIEW_SETTINGS } from "@/lib/shift-view"
import { requireOrgSession } from "@/lib/auth-guard"
import { reportError } from "@/lib/report-error"
import { REGISTRATION_ADMIN_SELECT, VOLUNTEER_ADMIN_SELECT } from "@/lib/admin-row-selects"
import { DEFAULT_LOCALE, OFFERED_LANGUAGES } from "@/i18n/locales"
import { publishedLanguages } from "@/i18n/offered-languages"
import { loadOfferedLanguages } from "@/lib/offered-languages-data"
import { titlesMatch } from "@/lib/confirm-title"
import { adminActor, diffFields, logEvent } from "@/lib/event-log"
import { z } from "zod"
import { validationError, notFoundResponse } from "@/lib/api-error"
import { frontDeskExpiryRealignment } from "@/lib/front-desk-access"
import { cappedText } from "@/lib/text-limits-schema"
import { showScheduleSchema } from "@/lib/show-schedule-schema"
import { EVENT_LOCATION_MAX, EVENT_TITLE_MAX, MARKDOWN_TEXT_MAX } from "@/lib/text-limits"
import { EVENT_KINDS, EVENT_PUBLIC_STATUSES } from "@/lib/statuses"
import { isPublishing, publishBlocker } from "@/lib/event-publish"
import { dayContactSchema } from "@/lib/day-contact"
import { cancelDeadlineSchema } from "@/lib/cancel-deadline-schema"
import { eventDatesRefusalBody, eventDatesWorkloadCheck, type PersonFindings } from "@/lib/workload-policy-data"

const common = serverTexts("commonAnswers")
const say = serverTexts("eventAnswers")

/** Raised inside the date change's transaction to roll it back (#1171, days-off rule). */
/** New dates that leave live shifts outside the period (#1786); the message names the days. */
class EventDatesOutsideError extends Error {}

class EventDatesRefusal extends Error {
  constructor(readonly people: PersonFindings[]) { super("Workload protection refuses the new dates") }
}

const schema = z.object({
  title: cappedText(EVENT_TITLE_MAX, "title").min(1).optional(),
  /** « Bénévolat » or « Activité » (#2049): what only volunteering has is hidden, never erased. Logged. */
  kind: z.enum(EVENT_KINDS).optional(),
  /** The language of its public page (#1981), null for the reader's browser; only one the association offers. Logged. */
  language: z.enum([DEFAULT_LOCALE, ...OFFERED_LANGUAGES]).nullable().optional(),
  description: cappedText(MARKDOWN_TEXT_MAX, "description").optional().nullable(),
  location: cappedText(EVENT_LOCATION_MAX, "location").optional().nullable(),
  startDate: civilDateSchema.optional(),
  endDate: civilDateSchema.optional(),
  publicInstructions: cappedText(MARKDOWN_TEXT_MAX, "instructions").optional().nullable(),
  confirmationMessage: cappedText(MARKDOWN_TEXT_MAX, "confirmation").optional().nullable(),
  publicStatus: z.enum(EVENT_PUBLIC_STATUSES).optional(),
  /** Unlisted events (#414): a strict boolean, logged as « visibilité ». */
  isListed: z.boolean().optional(),
  /** Registration window (#463): a switch, and an optional schedule as local « YYYY-MM-DDTHH:MM » in the organisation's zone. */
  registrationsOpen: z.boolean().optional(),
  registrationOpensAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).nullable().optional().or(z.literal("")),
  registrationClosesAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).nullable().optional().or(z.literal("")),
  /** Rolling window (#1922): shifts open this many weeks ahead; null opens them all. Logged. */
  openWeeksAhead: z.number().int().min(OPEN_WEEKS_MIN).max(OPEN_WEEKS_MAX).nullable().optional(),
  // Reminders of series dates (#1933): the event default, a person's own choice wins.
  seriesReminderDefault: z.enum(SERIES_REMINDER_CHOICES).optional(),
  /** Alert under the minimum (#1924): 1 to 3 days before each shift, or null for none. */
  minimumAlertDays: z.number().int().min(MINIMUM_ALERT_MIN_DAYS).max(MINIMUM_ALERT_MAX_DAYS).nullable().optional(),
  showSchedule: showScheduleSchema.optional(),
  reminderMessage: z.string().max(2000).optional().nullable(),
  remindersEnabled: z.boolean().optional(),
  requirePhone: z.boolean().optional(),
  /** Confirmation by email of public sign-ups (#1253): provisional places until the address is proven. Logged. */
  requireEmailConfirmation: z.boolean().optional(),
  /** Shift roster between volunteers (#1068): enables the volunteers' opt-in, shows nobody by itself. Logged. */
  shiftRosterEnabled: z.boolean().optional(),
  /** Accent colour of the public page (#300): a palette key, or null for the neutral header. */
  accentColorKey: z.enum(ACCENT_KEYS).optional().nullable(),
  /** Default view of the shifts on the public page (#1407): auto, frise or liste. */
  publicShiftView: z.enum(SHIFT_VIEW_SETTINGS).optional(),
  /** Overlapping shifts allowed for the whole event (#1467): a strict boolean. */
  overlapsAllowed: z.boolean().optional(),
  /** Notes between the teams of a poste (#1928). */
  teamNotesEnabled: z.boolean().optional(),
  replacementCallsEnabled: z.boolean().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  /** Day-of contact (#560), for registered volunteers only. Not in the event log: a phone number. */
  ...dayContactSchema,
  /** Volunteer self-cancellation deadline (#946): days and hours before each shift, null = until the start. */
  ...cancelDeadlineSchema,
}).refine(isCoordinatePair, { error: () => common("coordinatePair"), path: ["longitude"] })

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id } = await params

  const event = await db.event.findFirst({
    where: { id },
    include: {
      shifts: {
        // Never the personal link's token (#1009).
        include: { registrations: { where: { status: "active" }, select: { ...REGISTRATION_ADMIN_SELECT, volunteer: { select: VOLUNTEER_ADMIN_SELECT } } } },
        orderBy: [{ date: "asc" }, { displayOrder: "asc" }, { startTime: "asc" }],
      },
    },
  })

  if (!event) return notFoundResponse()

  return NextResponse.json(event)
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return validationError(parsed.error)

  const owned = await db.event.findFirst({
    where: { id },
    select: { id: true, title: true, kind: true, language: true, publicStatus: true, isListed: true, startDate: true, endDate: true, publicInstructions: true, remindersEnabled: true, requirePhone: true, requireEmailConfirmation: true, shiftRosterEnabled: true, publicShiftView: true, overlapsAllowed: true, cancelDeadlineDays: true, cancelDeadlineHours: true, registrationsOpen: true, registrationOpensAt: true, registrationClosesAt: true, openWeeksAhead: true, seriesReminderDefault: true, minimumAlertDays: true, teamNotesEnabled: true, replacementCallsEnabled: true, organization: { select: { timeZone: true, publicationApprovedAt: true, languages: true } } },
  })
  if (!owned) return notFoundResponse()

  const data = parsed.data
  if (data.language && data.language !== DEFAULT_LOCALE && !publishedLanguages(owned.organization.languages).includes(data.language)) {
    return NextResponse.json({ error: common("invalidRequest") }, { status: 400 })
  }
  // Whatever the interface (edit form, publish toggle, review page, direct call): no
  // publication without a live shift.
  if (isPublishing(owned.publicStatus, data.publicStatus)) {
    // An organisation awaiting validation (#810) prepares everything but publishes nothing.
    if (!canPublish(owned.organization)) return NextResponse.json({ error: say("publicationPending"), code: "publication_pending" }, { status: 409 })
    const blocker = await publishBlocker(db, id)
    if (blocker) return NextResponse.json({ error: blocker }, { status: 409 })
  }
  // The period stays in order whichever end is changed: compare with the stored other end.
  const nextStart = data.startDate ?? owned.startDate.toISOString().slice(0, 10)
  const nextEnd = data.endDate ?? owned.endDate.toISOString().slice(0, 10)
  if ((data.startDate || data.endDate) && !isOrderedPeriod(nextStart, nextEnd)) {
    return NextResponse.json({ error: common("date.order") }, { status: 400 })
  }
  const updateData: Record<string, unknown> = { ...data }
  // The schedule arrives as local times: convert in the organisation's zone, keep the order.
  const zone = orgTimeZone(owned.organization)
  const toInstant = (v: string | null | undefined) => (v ? localInputToUtc(v, zone, localDateTimeToUtc) : null)
  if (data.registrationOpensAt !== undefined) updateData.registrationOpensAt = toInstant(data.registrationOpensAt)
  if (data.registrationClosesAt !== undefined) updateData.registrationClosesAt = toInstant(data.registrationClosesAt)
  const nextOpens = data.registrationOpensAt !== undefined ? (updateData.registrationOpensAt as Date | null) : owned.registrationOpensAt
  const nextCloses = data.registrationClosesAt !== undefined ? (updateData.registrationClosesAt as Date | null) : owned.registrationClosesAt
  if (!isValidWindow(nextOpens, nextCloses)) return NextResponse.json({ error: say("windowOrder") }, { status: 400 })
  if (data.startDate) updateData.startDate = new Date(data.startDate)
  if (data.endDate) updateData.endDate = new Date(data.endDate)

  try {
    // New dates of a protected event with a days-off rule (#1171, lot 2): the periods it checks
    // follow the dates, so they are judged for everyone under the exclusive workload lock, and the
    // whole change is refused if someone's programme would break the rule.
    const datesChange = (data.startDate && data.startDate !== owned.startDate.toISOString().slice(0, 10)) || (data.endDate && data.endDate !== owned.endDate.toISOString().slice(0, 10))
    const event = datesChange
      ? await db.$transaction(async (tx) => {
        const live = await tx.shift.findMany({ where: { eventId: id, status: { not: "cancelled" } }, select: { date: true } })
        const outside = shiftsOutsidePeriodError(live.map((s) => s.date.toISOString().slice(0, 10)), nextStart, nextEnd)
        if (outside) throw new EventDatesOutsideError(outside)
        const refused = await eventDatesWorkloadCheck(tx, id, { startDate: nextStart, endDate: nextEnd })
        if (refused.length > 0) throw new EventDatesRefusal(refused)
        const updated = await tx.event.update({ where: { id }, data: updateData })
        // The front-desk accesses still live follow the event's last day (their stored end was
        // set at the invitation): see frontDeskExpiryRealignment.
        if (data.endDate && data.endDate !== owned.endDate.toISOString().slice(0, 10)) {
          await tx.adminEventAccess.updateMany(frontDeskExpiryRealignment(id, { endDate: new Date(data.endDate), timeZone: zone }, new Date()))
        }
        return updated
      })
      : data.openWeeksAhead !== undefined || data.kind !== undefined
        // The window (#1922), sent at all, is written under the workload's exclusive lock: a
        // sign-up running now judged the old one and commits first, the next one reads the new
        // one. Whether it changes is not judged on the value read before: a concurrent edit may
        // have changed it since. The kind (#2049) turns the workload limits off and on: same lock.
        ? await db.$transaction(async (tx) => {
          await lockWorkloadExclusive(tx, id)
          return tx.event.update({ where: { id }, data: updateData })
        })
        : await db.event.update({ where: { id }, data: updateData })

    // The page changes language at once on this server, without waiting for the list's next reading.
    if (data.language !== undefined) await loadOfferedLanguages().catch(reportError("offered-languages"))

    const { organization: _ownedOrg, ...ownedFields } = owned
    void _ownedOrg
    const eventChanges = diffFields(ownedFields, event, [
      "title",
      "kind",
      "language",
      "publicStatus",
      "startDate",
      "endDate",
      "publicInstructions",
      "remindersEnabled",
      "requirePhone",
      "requireEmailConfirmation",
      "shiftRosterEnabled",
      "publicShiftView",
      "overlapsAllowed",
      "cancelDeadlineDays",
      "cancelDeadlineHours",
      "isListed",
      "registrationsOpen",
      "registrationOpensAt",
      "registrationClosesAt",
      "openWeeksAhead",
      "seriesReminderDefault",
      "minimumAlertDays",
      "teamNotesEnabled",
      "replacementCallsEnabled",
    ])
    if (eventChanges) {
      const statusChangedTo = eventChanges.publicStatus?.to
      await logEvent({
        eventId: id,
        actor: adminActor(guard.session),
        action: statusChangedTo === "published" ? "event.published" : statusChangedTo === "archived" ? "event.archived" : "event.updated",
        entityType: "Event",
        entityId: id,
        changes: eventChanges,
      })
    }

    return NextResponse.json(event)
  } catch (err) {
    if (err instanceof EventDatesOutsideError) return NextResponse.json({ error: err.message, code: "shifts_outside_dates" }, { status: 409 })
    if (err instanceof EventDatesRefusal) return NextResponse.json(eventDatesRefusalBody(err.people), { status: 409 })
    // Not in the response: details can name tables or constraints. The log line keeps a code and the
    // scrubbed message only, never the raw error with the event's fields (src/lib/report-error.ts).
    reportError("event.update")(err)
    return NextResponse.json({ error: common("serverError") }, { status: 500 })
  }
}

const deleteSchema = z.object({ confirmTitle: z.string() })

/**
 * Permanently deletes an event. Only an archived event can be deleted, and the
 * caller must send the exact event title as confirmation. Shifts, registrations
 * and invitations are removed by cascade; volunteers stay in the org roster.
 * Archiving goes through PATCH { publicStatus: "archived" }.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession("owner")
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id } = await params

  const owned = await db.event.findFirst({ where: { id }, select: { id: true, title: true, publicStatus: true } })
  if (!owned) return notFoundResponse()

  if (owned.publicStatus !== "archived") {
    return NextResponse.json({ error: say("archiveFirst") }, { status: 409 })
  }

  const body = deleteSchema.safeParse(await req.json().catch(() => null))
  if (!body.success || !titlesMatch(body.data.confirmTitle, owned.title)) {
    return NextResponse.json({ error: say("wrongTitle") }, { status: 400 })
  }

  try {
    await db.event.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (err) {
    reportError("event.delete")(err)
    return NextResponse.json({ error: common("serverError") }, { status: 500 })
  }
}

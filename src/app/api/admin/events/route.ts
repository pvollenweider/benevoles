// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { serverTexts } from "@/i18n/answers"
import { civilDateSchema } from "@/lib/civil-date-schema"
import { MINIMUM_ALERT_MAX_DAYS, MINIMUM_ALERT_MIN_DAYS } from "@/lib/minimum-alert"
import { SERIES_REMINDER_CHOICES } from "@/lib/series-reminders"
import { OPEN_WEEKS_MAX, OPEN_WEEKS_MIN } from "@/lib/registration-window"
import { NextResponse } from "next/server"
import { EVENT_KINDS } from "@/lib/statuses"
import { isOrderedPeriod } from "@/lib/civil-date"
import { isCoordinatePair } from "@/lib/map-link"
import { ACCENT_KEYS } from "@/lib/event-accent"
import { SHIFT_VIEW_SETTINGS } from "@/lib/shift-view"
import { requireOrgSession } from "@/lib/auth-guard"
import { z } from "zod"
import { validationError } from "@/lib/api-error"
import { cappedText } from "@/lib/text-limits-schema"
import { showScheduleSchema } from "@/lib/show-schedule-schema"
import { EVENT_LOCATION_MAX, EVENT_TITLE_MAX, MARKDOWN_TEXT_MAX } from "@/lib/text-limits"
import { dayContactSchema } from "@/lib/day-contact"
import { cancelDeadlineSchema } from "@/lib/cancel-deadline-schema"
import { createEventRecord } from "@/lib/event-create"
import { adminActor, logEvent } from "@/lib/event-log"

const common = serverTexts("commonAnswers")

const schema = z.object({
  title: cappedText(EVENT_TITLE_MAX, "title").min(1),
  description: cappedText(MARKDOWN_TEXT_MAX, "description").optional(),
  location: cappedText(EVENT_LOCATION_MAX, "location").optional(),
  startDate: civilDateSchema,
  endDate: civilDateSchema,
  publicInstructions: cappedText(MARKDOWN_TEXT_MAX, "instructions").optional(),
  confirmationMessage: cappedText(MARKDOWN_TEXT_MAX, "confirmation").optional(),
  showSchedule: showScheduleSchema.optional(),
  /** « Bénévolat » or « Activité » (#2049); the organisation's default when absent. */
  kind: z.enum(EVENT_KINDS).optional(),
  requirePhone: z.boolean().optional(),
  requireEmailConfirmation: z.boolean().optional(),
  shiftRosterEnabled: z.boolean().optional(),
  /** Accent colour of the public page (#300): a palette key, or null for the neutral header. */
  accentColorKey: z.enum(ACCENT_KEYS).optional().nullable(),
  /** Default view of the shifts on the public page (#1407): auto, frise or liste. */
  publicShiftView: z.enum(SHIFT_VIEW_SETTINGS).optional(),
  /** Overlapping shifts allowed for the whole event (#1467): a strict boolean. */
  overlapsAllowed: z.boolean().optional(),
  /** Rolling window (#1922): weeks ahead, 1 to 52, or null; no sign-up exists yet, so no lock. */
  openWeeksAhead: z.number().int().min(OPEN_WEEKS_MIN).max(OPEN_WEEKS_MAX).nullable().optional(),
  seriesReminderDefault: z.enum(SERIES_REMINDER_CHOICES).optional(),
  /** Alert under the minimum (#1924): 1 to 3 days before each shift, or null for none. */
  minimumAlertDays: z.number().int().min(MINIMUM_ALERT_MIN_DAYS).max(MINIMUM_ALERT_MAX_DAYS).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  /** Day-of contact (#560), for registered volunteers only. */
  ...dayContactSchema,
  /** Volunteer self-cancellation deadline (#946): days and hours before each shift, null = until the start. */
  ...cancelDeadlineSchema,
}).refine(isCoordinatePair, { error: () => common("coordinatePair"), path: ["longitude"] }).refine((d) => isOrderedPeriod(d.startDate, d.endDate), { error: () => common("date.order"), path: ["endDate"] })

export async function GET() {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  // Counts only (#1860): every active registration row of every event was loaded to be counted.
  const events = await db.event.findMany({
    select: {
      id: true, slug: true, title: true, location: true, startDate: true, endDate: true, publicStatus: true,
      shifts: { select: { capacity: true, _count: { select: { registrations: { where: { status: "active" } } } } } },
    },
    orderBy: { startDate: "desc" },
  })

  const result = events.map((e) => {
    const totalCapacity = e.shifts.reduce((s, sh) => s + sh.capacity, 0)
    const totalRegistered = e.shifts.reduce((s, sh) => s + sh._count.registrations, 0)
    return {
      id: e.id,
      slug: e.slug,
      title: e.title,
      location: e.location,
      startDate: e.startDate,
      endDate: e.endDate,
      publicStatus: e.publicStatus,
      totalShifts: e.shifts.length,
      totalCapacity,
      totalRegistered,
      spotsLeft: totalCapacity - totalRegistered,
    }
  })

  return NextResponse.json(result)
}

export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return validationError(parsed.error)

  // Always a draft, listed by default; any publicStatus in the body is ignored (src/lib/event-create.ts).
  const created = await createEventRecord(db, organizationId, parsed.data)
  if (!created.ok) return NextResponse.json({ error: created.error }, { status: 400 })
  const event = created.event
  await logEvent({ eventId: event.id, actor: adminActor(guard.session), action: "event.created", entityType: "Event", entityId: event.id, changes: { title: { from: null, to: event.title } } })

  return NextResponse.json(event, { status: 201 })
}

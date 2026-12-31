// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { civilDateSchema } from "@/lib/civil-date-schema"
import { frenchAnswers } from "@/i18n/answers"
import { eventKindOf } from "@/lib/event-kind"
import { eventSlugFromTitle } from "@/lib/event-slug"
import { NextResponse } from "next/server"

import { z } from "zod"
import { requireOrgSession } from "@/lib/auth-guard"
import { validationError } from "@/lib/api-error"
import { adminActor, logEvent } from "@/lib/event-log"
import { OPEN_WEEKS_MAX, OPEN_WEEKS_MIN } from "@/lib/registration-window"
import { findTemplate, templateToEvent } from "@/lib/event-templates"
import { defaultHolidayCalendar } from "@/lib/shift-recurrence"
import { orgTimeZone } from "@/lib/time-zone"
import { newEventShiftSwapsEnabled } from "@/lib/shift-swap-data"
import { newEventWorkload } from "@/lib/workload-policy-data"
import { newEventSectorsEnabled } from "@/lib/sector-adoption"
import { EVENT_BUILD_TRANSACTION } from "@/lib/event-build-transaction"

const say = frenchAnswers("eventAnswers")

const schema = z.object({
  templateId: z.string().min(1),
  title: z.string().max(200).optional().default(""),
  startDate: civilDateSchema,
  /** Rolling window (#1922) proposed for a regular activity (#1918): weeks ahead, or null. */
  openWeeksAhead: z.number().int().min(OPEN_WEEKS_MIN).max(OPEN_WEEKS_MAX).nullable().optional(),
})

/** POST /api/admin/events/from-template (#395): a draft event with the template's shifts. */
export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId, session } = guard

  const parsed = schema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })

  const template = findTemplate(parsed.data.templateId)
  if (!template) return NextResponse.json({ error: say("templateUnknown") }, { status: 400 })

  const draft = templateToEvent(template, parsed.data)
  // A title whose slug is one of the site's own addresses (/tarifs, /admin…) is refused (src/lib/event-slug.ts).
  const slugged = eventSlugFromTitle(draft.title)
  if ("error" in slugged) return NextResponse.json({ error: slugged.error }, { status: 400 })
  let slug = slugged.slug
  const existing = await db.event.findFirst({ where: { slug }, select: { id: true } })
  if (existing) slug = `${slug}-${Date.now()}`

  // « Qui est inscrit » (#1068): a new event starts with the organisation's default.
  const org = await db.organization.findUnique({ where: { id: organizationId }, select: { shiftRosterDefault: true, sectorsDefault: true, shiftSwapsDefault: true, workloadPolicyDefault: true, eventKindDefault: true, timeZone: true } })
  // Sectors (#1147): the organisation's default, only while the organisation is available.
  const sectorsEnabled = await newEventSectorsEnabled(organizationId, org?.sectorsDefault)
  // Shift swaps (#1174, beta): the organisation's default, only while the capability can be adopted.
  const shiftSwapsEnabled = await newEventShiftSwapsEnabled(organizationId, org?.shiftSwapsDefault)
  // Workload protection (#1171, beta): the organisation's values copied, only while it can be adopted.
  const workload = await newEventWorkload(organizationId, org)
  // The event, its shifts and its recurring permanences in one transaction (#1848): all or nothing.
  const { event, recurringCount } = await db.$transaction(async (tx) => {
    const event = await tx.event.create({
      data: {
        title: draft.title,
        ...workload,
        shiftRosterEnabled: org?.shiftRosterDefault ?? true,
        kind: eventKindOf(org?.eventKindDefault),
        sectorsEnabled,
        shiftSwapsEnabled,
        slug,
        organizationId,
        startDate: new Date(draft.startDate),
        endDate: new Date(draft.endDate),
        publicStatus: "draft",
        isListed: true,
        // Registrations start closed (#463): opening them is a decision, like publishing.
        registrationsOpen: false,
        openWeeksAhead: parsed.data.openWeeksAhead ?? null,
        shifts: {
          create: draft.shifts.map((s) => ({ ...s, date: new Date(s.date), status: "open" })),
        },
      },
      select: { id: true, organization: { select: { timeZone: true } } },
    })

    // Recurring permanences (#866): each rule, then its shifts linked to it, leaving out the public
    // holidays suggested by the organisation's zone.
    const holidays = defaultHolidayCalendar(orgTimeZone(event.organization))
    let recurringCount = 0
    for (const { rule, shifts } of templateToEvent(template, parsed.data, holidays).recurrences) {
      const created = await tx.shiftRecurrence.create({
        data: { ...rule, eventId: event.id, fromDate: new Date(rule.fromDate), untilDate: new Date(rule.untilDate) },
      })
      await tx.shift.createMany({ data: shifts.map((s) => ({ ...s, eventId: event.id, date: new Date(s.date), status: "open", recurrenceId: created.id })) })
      recurringCount += shifts.length
    }
    return { event, recurringCount }
  }, EVENT_BUILD_TRANSACTION)

  await logEvent({ eventId: event.id, actor: adminActor(session), action: "event.created", entityType: "Event", entityId: event.id, changes: { title: { from: null, to: draft.title }, template: { from: null, to: template.id } } })
  return NextResponse.json({ id: event.id, shiftCount: draft.shifts.length + recurringCount }, { status: 201 })
}

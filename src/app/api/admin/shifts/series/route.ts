// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { clockSchema } from "@/lib/shift-time-schema"
import { civilDateSchema } from "@/lib/civil-date-schema"
import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { isDayInPeriod } from "@/lib/civil-date"
import { isCoordinatePair } from "@/lib/map-link"
import { z } from "zod"
import { shiftCapacitySchema } from "@/lib/shift-capacity-schema"
import { minVolunteersSchema } from "@/lib/min-volunteers-schema"
import { requireOrgSession } from "@/lib/auth-guard"

import { adminActor, logEvent } from "@/lib/event-log"
import { notFoundResponse, validationError } from "@/lib/api-error"
import { cappedText, notBlank } from "@/lib/text-limits-schema"
import { SHIFT_DESCRIPTION_MAX, SHIFT_LABEL_MAX, SHIFT_LOCATION_DETAILS_MAX, SHIFT_ROLE_NAME_MAX } from "@/lib/text-limits"
import { generateShiftSeries, seriesProblem } from "@/lib/shift-series"
import { SHIFT_CONTACT_NAME_MAX, SHIFT_CONTACT_PHONE_MAX, SHIFT_INSTRUCTIONS_MAX } from "@/lib/shift-info"
import { minVolunteersProblem } from "@/lib/staffing"
import { liveRoleShifts, ROLE_SETTINGS_SELECT, roleSettingsOf, type RoleSettings } from "@/lib/role-settings"
import { newShiftsSector } from "@/lib/sector-adoption"
import { frenchShiftProblem } from "@/lib/shift-problem-answer"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("planningAnswers")

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = any

const schema = z.object({
  eventId: z.string(),
  roleName: cappedText(SHIFT_ROLE_NAME_MAX, "roleName").refine(notBlank, { message: say("shift.roleRequired") }),
  label: cappedText(SHIFT_LABEL_MAX, "shiftLabel").optional(),
  description: cappedText(SHIFT_DESCRIPTION_MAX, "shiftDescription").optional(),
  date: civilDateSchema,
  startTime: clockSchema,
  endTime: clockSchema,
  slotMinutes: z.number().int(),
  breakMinutes: z.number().int().optional(),
  capacity: shiftCapacitySchema,
  // Minimum per shift (#949), the same on every shift of the series.
  minVolunteers: minVolunteersSchema,
  locationDetails: cappedText(SHIFT_LOCATION_DETAILS_MAX, "meetingPoint").optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  contactName: z.string().max(SHIFT_CONTACT_NAME_MAX).optional().nullable(),
  contactPhone: z.string().max(SHIFT_CONTACT_PHONE_MAX).optional().nullable(),
  instructions: z.string().max(SHIFT_INSTRUCTIONS_MAX).optional().nullable(),
  displayOrder: z.number().int().optional(),
  waitlistEnabled: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  minAge: z.number().int().min(0).max(120).nullable().optional(),
  /**
   * Sector chosen in the form (#1147), as for one shift (POST /api/admin/shifts): a new poste is
   * created in it, an existing poste keeps its own and a different one is refused (409). Absent:
   * as before, the poste's sector or none.
   */
  sectorId: z.string().min(1).nullable().optional(),
}).refine(isCoordinatePair, { message: common("coordinatePair"), path: ["longitude"] })
  .superRefine((d, ctx) => {
    const problem = minVolunteersProblem(d.minVolunteers, d.capacity)
    if (problem) ctx.addIssue({ code: "custom", message: frenchShiftProblem(problem), path: ["minVolunteers"] })
  })

/** Creates a series of shifts (#393) in one transaction: all of them, or none. */
export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })
  const { eventId, slotMinutes, breakMinutes, date, startTime, endTime, label, sectorId, ...rest } = parsed.data

  const problem = seriesProblem({ date, startTime, endTime, slotMinutes, breakMinutes })
  if (problem) return NextResponse.json({ error: frenchShiftProblem(problem) }, { status: 400 })

  const owned = await db.event.findFirst({ where: { id: eventId }, select: { id: true, startDate: true, endDate: true } })
  if (!owned) return notFoundResponse(common("eventNotFound"))
  if (!isDayInPeriod(parsed.data.date, owned.startDate, owned.endDate)) return NextResponse.json({ error: say("shift.outsideEvent") }, { status: 400 })

  const slots = generateShiftSeries({ date, startTime, endTime, slotMinutes, breakMinutes })
  const create = (tx: Tx, poste: Partial<RoleSettings> | null) =>
    Promise.all(
      slots.map((slot) =>
        tx.shift.create({
          data: {
            ...rest,
            eventId,
            label: label?.trim() || rest.roleName,
            date: new Date(slot.date),
            startTime: slot.startTime,
            endTime: slot.endTime,
            status: "open",
            ...poste,
          },
        }),
      ),
    )
  let shifts: Awaited<ReturnType<typeof create>>
  let sectorName: string | null = null
  if (sectorId === undefined) {
    // Shifts added to an existing poste take its settings (#986, #1002).
    const poste = roleSettingsOf(await db.shift.findMany({ where: liveRoleShifts(eventId, rest.roleName), select: ROLE_SETTINGS_SELECT }), rest.roleName)
    shifts = await db.$transaction((tx) => create(tx, poste))
  } else {
    // Sector first (#1147): checked and locked like one shift, the series written in the same transaction.
    const outcome = await db.$transaction(async (tx) => {
      const target = await newShiftsSector(tx, guard.organizationId, eventId, rest.roleName, sectorId)
      if (!target.ok) return target
      return { ok: true as const, value: { shifts: await create(tx, { ...target.value.poste, sectorId: target.value.sectorId }), name: target.value.sectorName } }
    })
    if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status })
    shifts = outcome.value.shifts
    sectorName = outcome.value.name
  }

  const actor = adminActor(guard.session)
  await Promise.all(
    shifts.map((shift) =>
      logEvent({
        eventId,
        actor,
        action: "shift.created",
        entityType: "Shift",
        entityId: shift.id,
        changes: {
          roleName: { from: null, to: shift.roleName },
          date: { from: null, to: shift.date.toISOString().slice(0, 10) },
          startTime: { from: null, to: shift.startTime },
          endTime: { from: null, to: shift.endTime },
          capacity: { from: null, to: shift.capacity },
          ...(sectorName ? { sector: { from: null, to: sectorName } } : {}),
        },
      }),
    ),
  )

  return NextResponse.json(shifts, { status: 201 })
}

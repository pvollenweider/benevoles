// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { shiftCapacitySchema } from "@/lib/shift-capacity-schema"
import { civilDateSchema } from "@/lib/civil-date"
import { requireOrgSession } from "@/lib/auth-guard"
import { clockSchema } from "@/lib/shift-time"
import { adminActor, logEvent } from "@/lib/event-log"
import { notFoundResponse, validationError } from "@/lib/api-error"
import { cappedText } from "@/lib/text-limits-schema"
import { SHIFT_LABEL_MAX, SHIFT_LOCATION_DETAILS_MAX, SHIFT_ROLE_NAME_MAX } from "@/lib/text-limits"
import { generateRecurrence, recurrenceProblem, type MonthWeek, type RecurrenceInput } from "@/lib/shift-recurrence"
import { SHIFT_CONTACT_NAME_MAX, SHIFT_CONTACT_PHONE_MAX, SHIFT_INSTRUCTIONS_MAX } from "@/lib/shift-info"
import { liveRoleShifts, ROLE_SETTINGS_SELECT, roleSettingsOf, type RoleSettings } from "@/lib/role-settings"
import { newShiftsSector } from "@/lib/sector-adoption"
import { compareCodeUnits, compareNumbers } from "@/lib/sort-order"
import { frenchShiftProblem } from "@/lib/shift-problem-answer"
import { frenchRhythm } from "@/lib/rhythm-answer"

const common = frenchAnswers("commonAnswers")

const schema = z.object({
  eventId: z.string(),
  roleName: cappedText(SHIFT_ROLE_NAME_MAX, "Le nom du poste").trim().min(1),
  label: cappedText(SHIFT_LABEL_MAX, "Le libellé du créneau").optional(),
  from: civilDateSchema,
  until: civilDateSchema,
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  everyWeeks: z.union([z.literal(1), z.literal(2)]),
  // Monthly pattern (#1920): absent or empty for the weekly one.
  monthWeeks: z.array(z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(-1)])).max(5).default([]),
  startTime: clockSchema,
  endTime: clockSchema,
  slotMinutes: z.number().int(),
  breakMinutes: z.number().int().optional(),
  capacity: shiftCapacitySchema,
  holidays: z.enum(["none", "FR", "CH"]),
  closures: z.array(civilDateSchema).max(366).default([]),
  locationDetails: cappedText(SHIFT_LOCATION_DETAILS_MAX, "Le lieu de rendez-vous").optional(),
  contactName: z.string().max(SHIFT_CONTACT_NAME_MAX).optional().nullable(),
  contactPhone: z.string().max(SHIFT_CONTACT_PHONE_MAX).optional().nullable(),
  instructions: z.string().max(SHIFT_INSTRUCTIONS_MAX).optional().nullable(),
  displayOrder: z.number().int().optional(),
  waitlistEnabled: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  /**
   * Sector chosen in the form (#1147), as for one shift (POST /api/admin/shifts): a new poste is
   * created in it, an existing poste keeps its own and a different one is refused (409). Absent:
   * as before, the poste's sector or none. Every date is created now, with the rule: no later
   * generation needs it, so the rule itself stores no sector.
   */
  sectorId: z.string().min(1).nullable().optional(),
})

const day = (d: Date) => d.toISOString().slice(0, 10)

/**
 * Creates a recurring permanence (#866): the rule and every shift it gives, in one transaction,
 * all or none. The shifts are ordinary shifts linked to the rule.
 */
export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })
  const { eventId, roleName, label, from, until, weekdays, everyWeeks: everyWeeksAsked, monthWeeks: monthWeeksAsked, startTime, endTime, slotMinutes, breakMinutes = 0, capacity, holidays, closures, sectorId, ...info } = parsed.data
  // The monthly pattern ignores every other week: stored as 1 so the rule reads back unambiguously.
  const monthWeeks = [...new Set(monthWeeksAsked)].sort(compareNumbers) as MonthWeek[]
  const everyWeeks = monthWeeks.length > 0 ? 1 : everyWeeksAsked

  const owned = await db.event.findFirst({ where: { id: eventId }, select: { id: true, startDate: true, endDate: true } })
  if (!owned) return notFoundResponse(common("eventUnknown"))

  const input: RecurrenceInput = {
    from, until, weekdays: [...new Set(weekdays)].sort(compareNumbers) as RecurrenceInput["weekdays"], everyWeeks, monthWeeks,
    startTime, endTime, slotMinutes, breakMinutes, holidays, closures: [...new Set(closures)].sort(compareCodeUnits),
  }
  const problem = recurrenceProblem(input, { start: day(owned.startDate), end: day(owned.endDate) })
  if (problem) return NextResponse.json({ error: frenchShiftProblem(problem) }, { status: 400 })

  const { shifts: slots } = generateRecurrence(input)
  const shiftLabel = label?.trim() || roleName
  // Shifts added to an existing poste take its settings (#986, #1002). With a sector chosen in the
  // form (#1147), it is checked and locked like one shift, in the transaction that writes them.
  const poste = sectorId === undefined
    ? roleSettingsOf(await db.shift.findMany({ where: liveRoleShifts(eventId, roleName), select: ROLE_SETTINGS_SELECT }), roleName)
    : null
  const outcome = await db.$transaction(async (tx) => {
    let settings: Partial<RoleSettings> | null = poste
    let sectorName: string | null = null
    if (sectorId !== undefined) {
      const target = await newShiftsSector(tx, guard.organizationId, eventId, roleName, sectorId)
      if (!target.ok) return target
      settings = { ...target.value.poste, sectorId: target.value.sectorId }
      sectorName = target.value.sectorName
    }
    const rule = await tx.shiftRecurrence.create({
      data: {
        eventId, roleName, label: shiftLabel, weekdays: input.weekdays, everyWeeks, monthWeeks, startTime, endTime, slotMinutes, breakMinutes,
        capacity, fromDate: new Date(from), untilDate: new Date(until), holidays, closures: input.closures,
      },
    })
    const created = await tx.shift.createMany({
      data: slots.map((slot) => ({
        ...info,
        eventId,
        roleName,
        label: shiftLabel,
        capacity,
        date: new Date(slot.date),
        startTime: slot.startTime,
        endTime: slot.endTime,
        status: "open",
        recurrenceId: rule.id,
        ...settings,
      })),
    })
    return { ok: true as const, value: { rule, count: created.count, sectorName } }
  })
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status })
  const { rule, count, sectorName } = outcome.value

  // One entry for the whole rule: hundreds of « shift.created » lines would drown the log.
  await logEvent({
    eventId,
    actor: adminActor(guard.session),
    action: "recurrence.created",
    entityType: "ShiftRecurrence",
    entityId: rule.id,
    changes: {
      roleName: { from: null, to: roleName },
      from: { from: null, to: from },
      until: { from: null, to: until },
      // The rhythm in words (#1920): « chaque mardi », « le 2e samedi du mois ».
      rhythm: { from: null, to: frenchRhythm({ weekdays: input.weekdays, everyWeeks, monthWeeks: monthWeeks ?? [] }) },
      startTime: { from: null, to: startTime },
      endTime: { from: null, to: endTime },
      shiftCount: { from: null, to: count },
      ...(sectorName ? { sector: { from: null, to: sectorName } } : {}),
    },
  })

  const shifts = await db.shift.findMany({ where: { recurrenceId: rule.id }, orderBy: [{ date: "asc" }, { startTime: "asc" }] })
  return NextResponse.json({
    recurrenceId: rule.id,
    rule: { ...rule, fromDate: day(rule.fromDate), untilDate: day(rule.untilDate) },
    shifts,
  }, { status: 201 })
}

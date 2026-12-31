// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Creating one shift, shared by the shift route and by the changes an MCP assistant proposes
 * (#1742, lot 5): one path, so a proposal is held to the same checks, poste settings and sector
 * rules as the shift editor. Logging stays with the caller. Editing is in shift-update.ts.
 */

import { frenchAnswers } from "@/i18n/answers"
import { z } from "zod"
import { placeChoiceProblem } from "@/lib/places"
import { civilDateSchema, isDayInPeriod, SHIFT_OUTSIDE_EVENT_ERROR } from "@/lib/civil-date"
import { COORDINATE_PAIR_ERROR, isCoordinatePair } from "@/lib/map-link"
import { shiftCapacitySchema } from "@/lib/shift-capacity-schema"
import { minVolunteersSchema } from "@/lib/min-volunteers-schema"
import { clockSchema, SAME_TIME_ERROR } from "@/lib/shift-time"
import { cappedText, notBlank } from "@/lib/text-limits-schema"
import { SHIFT_DESCRIPTION_MAX, SHIFT_INTERNAL_NOTES_MAX, SHIFT_LABEL_MAX, SHIFT_LOCATION_DETAILS_MAX, SHIFT_ROLE_NAME_MAX } from "@/lib/text-limits"
import { SHIFT_CONTACT_NAME_MAX, SHIFT_CONTACT_PHONE_MAX, SHIFT_INSTRUCTIONS_MAX } from "@/lib/shift-info"
import { minVolunteersProblem } from "@/lib/staffing"
import { liveRoleShifts, ROLE_SETTINGS_SELECT, roleSettingsOf } from "@/lib/role-settings"
import { newShiftsSector } from "@/lib/sector-adoption"
import { frenchShiftProblem } from "./shift-problem-answer"
import { frenchPlaces } from "./places-answer"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("planningAnswers")

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

export const shiftCreateSchema = z.object({
  eventId: z.string(),
  roleName: cappedText(SHIFT_ROLE_NAME_MAX, "roleName").refine(notBlank, { message: say("shift.roleRequired") }),
  label: cappedText(SHIFT_LABEL_MAX, "shiftLabel").refine(notBlank, { message: say("shift.labelRequired") }),
  description: cappedText(SHIFT_DESCRIPTION_MAX, "shiftDescription").optional(),
  date: civilDateSchema,
  startTime: clockSchema,
  endTime: clockSchema,
  capacity: shiftCapacitySchema,
  // Minimum per shift (#949): 1 to capacity, null = none (the same as capacity).
  minVolunteers: minVolunteersSchema,
  locationDetails: cappedText(SHIFT_LOCATION_DETAILS_MAX, "meetingPoint").optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  contactName: z.string().max(SHIFT_CONTACT_NAME_MAX).optional().nullable(),
  contactPhone: z.string().max(SHIFT_CONTACT_PHONE_MAX).optional().nullable(),
  instructions: z.string().max(SHIFT_INSTRUCTIONS_MAX).optional().nullable(),
  displayOrder: z.number().int().optional(),
  internalNotes: cappedText(SHIFT_INTERNAL_NOTES_MAX, "internalNotes").optional(),
  waitlistEnabled: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  minAge: z.number().int().min(0).max(120).nullable().optional(),
  /** « Repas sur le pouce possible » (#1171, lot 2): the meal can be taken during this mission. */
  mealOnTheGo: z.boolean().optional(),
  /** Place of the mission (#1171, lot 2): an active place of the event, or null (not checked for travel). */
  placeId: z.string().min(1).nullable().optional(),
  /**
   * Sector chosen in the form (#1147), for an event that adopted sectors: an active sector of the
   * event, or null for « Autres postes ». A new poste is created in it; an existing poste keeps its
   * own sector, and a different one is refused (409). Absent: as before, the poste's sector or none.
   */
  sectorId: z.string().min(1).nullable().optional(),
}).refine((d) => d.startTime !== d.endTime, { message: SAME_TIME_ERROR, path: ["endTime"] }).refine(isCoordinatePair, { message: COORDINATE_PAIR_ERROR, path: ["longitude"] })
  .superRefine((d, ctx) => {
    const problem = minVolunteersProblem(d.minVolunteers, d.capacity)
    if (problem) ctx.addIssue({ code: "custom", message: frenchShiftProblem(problem), path: ["minVolunteers"] })
  })

export type ShiftCreateInput = z.infer<typeof shiftCreateSchema>

export type WriteProblem = { ok: false; status: number; error: string; field?: string }

/** The checks made before a new shift is written: the event is the organisation's, the day is in it, the place is active. */
export async function shiftCreateProblem(db: Db, organizationId: string, data: ShiftCreateInput): Promise<WriteProblem | null> {
  const owned = await db.event.findFirst({ where: { id: data.eventId, organizationId }, select: { id: true, startDate: true, endDate: true } })
  if (!owned) return { ok: false, status: 404, error: common("eventUnknown") }
  if (!isDayInPeriod(data.date, owned.startDate, owned.endDate)) return { ok: false, status: 400, error: SHIFT_OUTSIDE_EVENT_ERROR }
  if (data.placeId) {
    const placeProblem = placeChoiceProblem(await db.eventPlace.findMany({ where: { eventId: data.eventId }, select: { id: true, name: true, archivedAt: true } }), data.placeId, null)
    if (placeProblem) return { ok: false, status: 400, error: frenchPlaces(`refused.${placeProblem}`), field: "placeId" }
  }
  return null
}

type Created = { ok: true; shift: { id: string } & Record<string, unknown>; sectorName: string | null }

/**
 * Writes a new shift already checked by shiftCreateProblem. With `sectorId` given, `tx` must be a
 * transaction: the sector is checked under the locks a sector write takes (newShiftsSector).
 */
export async function writeNewShift(tx: Db, organizationId: string, data: ShiftCreateInput): Promise<WriteProblem | Created> {
  if (data.sectorId === undefined) {
    // A shift added to an existing poste takes its settings (#986, #1002): colour, limit, access,
    // cumulable, order and sector belong to the poste. A new poste keeps the defaults and the form's order.
    const poste = roleSettingsOf(await tx.shift.findMany({ where: liveRoleShifts(data.eventId, data.roleName), select: ROLE_SETTINGS_SELECT }), data.roleName)
    const shift = await tx.shift.create({ data: { ...data, date: new Date(data.date), status: "open", ...poste } })
    return { ok: true, shift, sectorName: null }
  }
  // Sector first (#1147): never an archived sector or another event's, and an existing poste in
  // another sector is refused, never moved by a shift.
  const target = await newShiftsSector(tx, organizationId, data.eventId, data.roleName, data.sectorId ?? null)
  if (!target.ok) return target
  const shift = await tx.shift.create({ data: { ...data, date: new Date(data.date), status: "open", ...target.value.poste, sectorId: target.value.sectorId } })
  return { ok: true, shift, sectorName: target.value.sectorName }
}

/** Both, on one client (a transaction, for the changes an assistant proposes). */
export async function createShiftRecord(tx: Db, organizationId: string, data: ShiftCreateInput): Promise<WriteProblem | Created> {
  return (await shiftCreateProblem(tx, organizationId, data)) ?? writeNewShift(tx, organizationId, data)
}

/** The changes logged for a new shift. */
export function createdShiftChanges(data: Pick<ShiftCreateInput, "roleName" | "date" | "startTime" | "endTime" | "capacity" | "minVolunteers">, sectorName: string | null) {
  return {
    roleName: { from: null, to: data.roleName },
    date: { from: null, to: data.date },
    startTime: { from: null, to: data.startTime },
    endTime: { from: null, to: data.endTime },
    capacity: { from: null, to: data.capacity },
    ...(data.minVolunteers != null ? { minVolunteers: { from: null, to: data.minVolunteers } } : {}),
    ...(sectorName ? { sector: { from: null, to: sectorName } } : {}),
  }
}


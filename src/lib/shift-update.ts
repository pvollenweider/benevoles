// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Editing one shift, shared by the shift route and by the changes an MCP assistant proposes
 * (#1742, lot 5): the same checks, poste settings, workload protection, swap endings and
 * « créneau modifié » emails. Never delivers: returns the payloads, which the caller enqueues in
 * its transaction and delivers after the commit. Logging stays with the caller.
 */

import { clockSchema } from "@/lib/shift-time-schema"
import { civilDateSchema } from "@/lib/civil-date-schema"
import { frenchAnswers } from "@/i18n/answers"
import { z } from "zod"
import { placeChoiceProblem } from "@/lib/places"
import { isDayInPeriod } from "@/lib/civil-date"
import { isCoordinatePair } from "@/lib/map-link"
import { shiftCapacitySchema } from "@/lib/shift-capacity-schema"
import { minVolunteersSchema } from "@/lib/min-volunteers-schema"
import { diffFields, type LogActor } from "@/lib/event-log"
import { registrationToken } from "@/lib/token-vault"
import { collectNotifications } from "@/lib/notifications/outbox"
import type { NotificationPayload } from "@/lib/notifications/types"
import { cappedText, notBlank } from "@/lib/text-limits-schema"
import { SHIFT_DESCRIPTION_MAX, SHIFT_INTERNAL_NOTES_MAX, SHIFT_LABEL_MAX, SHIFT_LOCATION_DETAILS_MAX, SHIFT_ROLE_NAME_MAX } from "@/lib/text-limits"
import { SHIFT_CONTACT_NAME_MAX, SHIFT_CONTACT_PHONE_MAX, SHIFT_INSTRUCTIONS_MAX } from "@/lib/shift-info"
import { minVolunteersProblem } from "@/lib/staffing"
import { liveRoleShifts, ROLE_SETTINGS_SELECT, roleSettingsOf } from "@/lib/role-settings"
import { endSwapsIn } from "@/lib/shift-swap-server"
import { shiftMateriallyChanged } from "@/lib/shift-swaps"
import { checkScheduleEdit, ScheduleEditRefusalError } from "@/lib/workload-guard"
import type { WriteProblem } from "@/lib/shift-create"
import { formatCalendarDay } from "./utils"
import { frenchShiftProblem } from "./shift-problem-answer"
import { frenchPlaces } from "./places-answer"

const say = frenchAnswers("planningAnswers")
const common = frenchAnswers("commonAnswers")

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

export const shiftUpdateSchema = z.object({
  roleName: cappedText(SHIFT_ROLE_NAME_MAX, "roleName").refine(notBlank, { message: say("shift.roleRequired") }).optional(),
  label: cappedText(SHIFT_LABEL_MAX, "shiftLabel").refine(notBlank, { message: say("shift.labelRequired") }).optional(),
  description: cappedText(SHIFT_DESCRIPTION_MAX, "shiftDescription").optional().nullable(),
  date: civilDateSchema.optional(),
  startTime: clockSchema.optional(),
  endTime: clockSchema.optional(),
  capacity: shiftCapacitySchema.optional(),
  // Minimum per shift (#949): null removes it; checked against the places it will have.
  minVolunteers: minVolunteersSchema,
  status: z.enum(["open", "full", "closed", "cancelled"]).optional(),
  locationDetails: cappedText(SHIFT_LOCATION_DETAILS_MAX, "meetingPoint").optional().nullable(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  contactName: z.string().max(SHIFT_CONTACT_NAME_MAX).optional().nullable(),
  contactPhone: z.string().max(SHIFT_CONTACT_PHONE_MAX).optional().nullable(),
  instructions: z.string().max(SHIFT_INSTRUCTIONS_MAX).optional().nullable(),
  displayOrder: z.number().int().optional(),
  internalNotes: cappedText(SHIFT_INTERNAL_NOTES_MAX, "internalNotes").optional().nullable(),
  waitlistEnabled: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  minAge: z.number().int().min(0).max(120).nullable().optional(),
  /** « Repas sur le pouce possible » (#1171, lot 2); removing it is judged like new hours. */
  mealOnTheGo: z.boolean().optional(),
  /** Place of the mission (#1171, lot 2); a new place is judged like new hours. */
  placeId: z.string().min(1).nullable().optional(),
  // Caller can opt out of notifying volunteers (default true): of new hours, and of a cancellation
  // (AUTHZ-15, « Ne pas prévenir les inscrits »).
  notifyVolunteers: z.boolean().optional(),
}).refine((d) => !(d.startTime && d.endTime) || d.startTime !== d.endTime, { message: say("shift.sameTime"), path: ["endTime"] }).refine(isCoordinatePair, { message: common("coordinatePair"), path: ["longitude"] })

export type ShiftUpdateInput = Omit<z.infer<typeof shiftUpdateSchema>, "notifyVolunteers">

/** A shift as the update reads it: its event, and its active registrations with their volunteer. */
export type ShiftBeforeUpdate = {
  id: string
  eventId: string
  date: Date
  startTime: string
  endTime: string
  capacity: number
  minVolunteers: number | null
  placeId: string | null
  mealOnTheGo: boolean
  roleName: string
  status: string
  event: { id: string; title: string; organizationId: string; startDate: Date; endDate: Date; organization: { slug: string } }
  registrations: { id: string; volunteerId: string; editTokenEnc: string | null; editTokenLegacy: string | null; volunteer: { email: string; firstName: string } }[]
} & Record<string, unknown>

export const SHIFT_BEFORE_UPDATE_INCLUDE = {
  event: { select: { id: true, title: true, slug: true, organizationId: true, startDate: true, endDate: true, organization: { select: { slug: true } } } },
  registrations: { where: { status: "active" }, include: { volunteer: true } },
} as const

/** The checks made before an edit is written: the day, the length, the minimum, the place. */
export async function shiftUpdateProblem(db: Db, before: ShiftBeforeUpdate, patch: ShiftUpdateInput): Promise<WriteProblem | null> {
  if (patch.date && !isDayInPeriod(patch.date, before.event?.startDate, before.event?.endDate)) return { ok: false, status: 400, error: say("shift.outsideEvent") }
  // Start and end as they will be (#1024): a start moved alone keeps the stored end, so it is
  // refused when it lands on that end rather than saved as a shift of no length.
  if ((patch.startTime ?? before.startTime) === (patch.endTime ?? before.endTime)) return { ok: false, status: 400, error: say("shift.sameTime") }
  // The minimum and the places as they will be (#949): lowering the places under the minimum is
  // refused until the minimum is lowered too.
  const minProblem = minVolunteersProblem(patch.minVolunteers !== undefined ? patch.minVolunteers : before.minVolunteers, patch.capacity ?? before.capacity)
  if (minProblem) return { ok: false, status: 400, error: frenchShiftProblem(minProblem) }
  if (patch.placeId !== undefined && patch.placeId !== before.placeId) {
    const placeProblem = placeChoiceProblem(await db.eventPlace.findMany({ where: { eventId: before.eventId }, select: { id: true, name: true, archivedAt: true } }), patch.placeId, before.placeId)
    if (placeProblem) return { ok: false, status: 400, error: frenchPlaces(`refused.${placeProblem}`), field: "placeId" }
  }
  return null
}

function fmtDate(d: Date) {
  return formatCalendarDay(d)
}

export const SHIFT_LOGGED_FIELDS = ["roleName", "label", "date", "startTime", "endTime", "capacity", "minVolunteers", "status", "waitlistEnabled", "requiresApproval", "minAge", "mealOnTheGo", "placeId"] as const

/**
 * Writes one edit inside the caller's transaction (`opts.read` reads the poste's settings, the
 * transaction by default) (not a cancellation: that is cancelShift). The
 * workload protection judges new hours, meal or place first and throws ScheduleEditRefusalError;
 * a material change ends the swaps agreed on the old terms; new hours give the people registered a
 * « créneau modifié » email unless `notify` is false. Returns the payloads to enqueue in the same
 * transaction, and the changes to log.
 */
export async function updateShiftInTx(tx: Db, before: ShiftBeforeUpdate, patch: ShiftUpdateInput, opts: { actor: LogActor; notify: boolean; read?: Db }): Promise<{ after: { id: string; updatedAt: Date; label: string; date: Date; startTime: string; endTime: string } & Record<string, unknown>; payloads: NotificationPayload[]; changes: ReturnType<typeof diffFields> }> {
  const id = before.id
  const updateData: Record<string, unknown> = { ...patch }
  // A shift moved to an existing poste takes its settings (#986, #1002): colour, limit, access,
  // cumulable and order, over the order the form sends. A poste new to the event keeps the shift's
  // own, so renaming a lone shift's poste drops none of them.
  if (patch.roleName !== undefined && patch.roleName !== before.roleName) {
    const poste = roleSettingsOf(await (opts.read ?? tx).shift.findMany({ where: liveRoleShifts(before.eventId, patch.roleName), select: ROLE_SETTINGS_SELECT }), patch.roleName)
    if (poste) Object.assign(updateData, poste)
  }
  if (patch.date) updateData.date = new Date(patch.date)

  const timesMove = (patch.date !== undefined && patch.date !== before.date.toISOString().slice(0, 10))
    || (patch.startTime !== undefined && patch.startTime !== before.startTime)
    || (patch.endTime !== undefined && patch.endTime !== before.endTime)
  // Removing « repas sur le pouce possible » can take the meal away from people holding the shift
  // (Codex, lot 2): judged like new hours. Setting it can only help, judged all the same (cheap).
  const mealMoves = patch.mealOnTheGo !== undefined && patch.mealOnTheGo !== before.mealOnTheGo
  // A new place is judged too (travel margin): a mission elsewhere may be too close now.
  const placeMoves = patch.placeId !== undefined && (patch.placeId ?? null) !== before.placeId
  // Workload protection (#1171): new hours are judged for every person holding the shift, before
  // anything is written; one refusal refuses the edit.
  if (timesMove || mealMoves || placeMoves) {
    const refusals = await checkScheduleEdit(tx, before.eventId, [{
      id,
      date: patch.date ?? before.date,
      startTime: patch.startTime ?? before.startTime,
      endTime: patch.endTime ?? before.endTime,
      mealOnTheGo: patch.mealOnTheGo ?? before.mealOnTheGo,
      placeId: patch.placeId !== undefined ? patch.placeId : before.placeId,
      placeName: null,
    }])
    if (refusals.length > 0) throw new ScheduleEditRefusalError(refusals, timesMove ? "hours" : placeMoves ? "place" : "shiftMeal")
  }
  const after = await tx.shift.update({ where: { id }, data: updateData })
  // A new time, day, place, poste or requirement ends the swap requests agreed on the old one
  // (#1174 E13): never applied to terms nobody agreed to.
  if (shiftMateriallyChanged(before, after)) await endSwapsIn(tx, { shiftIds: [id] }, "shift_changed", opts.actor)

  const scheduleChanged =
    (patch.date && before.date.toISOString() !== after.date.toISOString()) ||
    (patch.startTime && before.startTime !== after.startTime) ||
    (patch.endTime && before.endTime !== after.endTime)

  // Through the outbox (#311): the caller enqueues these in its transaction, retried if SMTP fails.
  const outbox = collectNotifications()
  if (scheduleChanged && opts.notify && before.registrations.length > 0) {
    for (const reg of before.registrations) {
      await outbox.send({
        kind: "shift_modified",
        dedupeKey: `shift_modified:${reg.id}:${after.updatedAt.toISOString()}`,
        recipient: { email: reg.volunteer.email, name: reg.volunteer.firstName },
        volunteerId: reg.volunteerId,
        organizationId: before.event.organizationId,
        data: {
          volunteerName: reg.volunteer.firstName,
          eventTitle: before.event.title,
          orgSlug: before.event.organization.slug,
          shiftLabel: after.label,
          oldDate: fmtDate(before.date),
          newDate: fmtDate(after.date),
          oldStart: before.startTime,
          newStart: after.startTime,
          oldEnd: before.endTime,
          newEnd: after.endTime,
          editToken: registrationToken.reveal(reg),
        },
      })
    }
  }
  return { after, payloads: outbox.payloads, changes: diffFields(before, after, [...SHIFT_LOGGED_FIELDS]) }
}

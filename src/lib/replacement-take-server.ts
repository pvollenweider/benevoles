// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { volunteeringOnly } from "./event-kind"
import { absenceRanges } from "@/lib/volunteer-absence-db"
import { dayInAbsences } from "@/lib/volunteer-absence"
import { hashCharterText } from "@/lib/charter-hash"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { checkAnswers } from "@/lib/event-questions"
import { memberPosteRefusal } from "@/lib/member-poste-rules"
import { askedQuestions } from "@/lib/question-scope"
import { BOOKED_STATUSES, LIVE_STATUSES, ShiftFullError } from "@/lib/registration-capacity"
import { dayKey } from "@/lib/registration-series"
import { RoleLimitError } from "@/lib/role-limit"
import { clearShiftDeclines } from "@/lib/shift-decline-clear"
import {
  AssignedOnlyError, OverlapError, SignupRefusalError, SignupWorkloadError,
  judgeSignupWorkload, lockSignupShifts, planSignupPlacements, type SignupTx,
} from "@/lib/signup-transaction"
import { orgTimeZone } from "@/lib/time-zone"
import { registrationToken } from "@/lib/token-vault"
import { eventAsksConvention, resolveCharterText } from "@/lib/volunteer-charter"

/**
 * Giving a freed place to someone who answers a replacement call (#1927), in the caller's
 * transaction: the public sign-up's own checks under lock (src/lib/signup-transaction.ts), plus what
 * is particular to a call. The person must still agree to be called, still have a place on the event,
 * and not have declared an absence; the shift's waitlist always comes first; and nobody ever lands on
 * a waitlist from here: the place is taken, or it is gone.
 *
 * The event's registration dates and rolling window are not asked: a call is the organiser's own request, most useful
 * once registrations are closed. Locks in the usual order: workload, shift, volunteer.
 */

export type ReplacementRefusal =
  /** The shift has begun, is closed or cancelled, or the event no longer takes calls. */
  | "closed"
  /** The person took their agreement back, or has no place left on the event. */
  | "not_in_pool"
  /** Someone was quicker. */
  | "full"
  /** Someone is on the shift's waitlist: the place is theirs first. */
  | "waitlist"
  | "absent" | "reserved" | "minimum_age" | "overlap" | "role_limit" | "workload"
  /** A phone number or an answer the poste requires is missing: the sign-up form asks for it. */
  | "incomplete"
  /** The organisation's convention must be accepted, as it reads now. */
  | "convention"

export type ReplacementTaken =
  | { ok: true; status: "active" | "requested"; registrationId: string; created: boolean }
  | { ok: false; reason: ReplacementRefusal }

/** Whether the answers already stored are enough for the questions the poste asks. */
export function storedAnswersComplete(asked: Parameters<typeof checkAnswers>[0], values: Map<string, string[]>): boolean {
  const raw = Object.fromEntries(asked.flatMap((q) => {
    const v = values.get(q.id)
    return v && v.length > 0 ? [[q.id, q.type === "multiple" ? v : v[0]]] : []
  }))
  return checkAnswers(asked, raw).ok
}

const refuse = (reason: ReplacementRefusal): ReplacementTaken => ({ ok: false, reason })

export async function takeReplacementPlace(tx: SignupTx, input: {
  eventId: string
  shiftId: string
  volunteerId: string
  /** The new registration's personal token, in clear: the caller emails it. */
  token: string
  /** The convention's text the person accepted just now, hashed; null when none was shown. */
  charter: { hash: string; at: Date } | null
}): Promise<ReplacementTaken> {
  const { eventId, shiftId, volunteerId, charter } = input
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: { organizationId: true, organization: { select: { timeZone: true } } },
  })
  if (!event?.organizationId) return refuse("closed")
  const timeZone = orgTimeZone(event.organization)

  let locked
  try {
    locked = await lockSignupShifts(tx, { eventId, shifts: [{ id: shiftId }], lockIds: [shiftId], shiftShareLink: null, timeZone, beyondWindow: true })
  } catch (e) {
    if (e instanceof AssignedOnlyError || e instanceof SignupRefusalError) return refuse("closed")
    throw e
  }
  const { current, workloadGate } = locked
  const shift = current[0]
  if (shiftStartsAt(shift, timeZone).getTime() <= Date.now()) return refuse("closed")

  const [member] = await tx.$queryRaw<{ id: string; active: boolean; tags: string[]; birthDate: Date | null; phone: string | null }[]>`
    SELECT id, active, tags, "birthDate", phone FROM "Volunteer"
    WHERE id = ${volunteerId} AND "organizationId" = ${event.organizationId} AND "erasedAt" IS NULL AND "mergedIntoId" IS NULL FOR UPDATE`
  if (!member) return refuse("not_in_pool")

  // Already there, by this call (a double click) or on their own: the same good news, nothing written.
  const held = await tx.registration.findFirst({
    where: { shiftId, volunteerId, status: { in: [...BOOKED_STATUSES] } },
    select: { id: true, status: true },
  })
  if (held?.status === "active" || held?.status === "requested") return { ok: true, status: held.status, registrationId: held.id, created: false }
  // Waiting for this very shift, or offered it: their turn comes through the waitlist.
  if (held) return refuse("waitlist")

  // Read after the locks, as they are now. The agreement's row is locked, so taking it back waits
  // for this place, or is seen here.
  const settings = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      kind: true, publicStatus: true, replacementCallsEnabled: true, personalDataAnonymizedAt: true, requirePhone: true, overlapsAllowed: true,
      organization: { select: { volunteerConventionEnabled: true, volunteerCharter: true, hasOrgInsurance: true } },
      questions: { where: { archivedAt: null }, orderBy: { position: "asc" } },
    },
  })
  if (settings.publicStatus !== "published" || !volunteeringOnly(settings, settings.replacementCallsEnabled) || settings.personalDataAnonymizedAt) return refuse("closed")
  const agreed = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "ReplacementPoolMember" WHERE "eventId" = ${eventId} AND "volunteerId" = ${volunteerId} FOR SHARE`
  const present = await tx.registration.findFirst({ where: { eventId, volunteerId, status: { in: [...LIVE_STATUSES] } }, orderBy: [{ phone: { sort: "desc", nulls: "last" } }, { id: "asc" }], select: { phone: true } })
  if (agreed.length === 0 || !present) return refuse("not_in_pool")

  if (dayInAbsences(dayKey(shift.date), await absenceRanges(tx, volunteerId, shift.date))) return refuse("absent")
  const rule = await memberPosteRefusal(tx, { eventId, shift, member })
  if (rule) return refuse(rule)
  // The number given at sign-up may be on the registration only, not on the member's record.
  const phone = present.phone?.trim() || null
  if (settings.requirePhone && !phone && !member.phone?.trim()) return refuse("incomplete")
  const asked = askedQuestions(settings.questions, [shift.roleName])
  if (asked.length > 0) {
    const stored = await tx.questionAnswer.findMany({ where: { eventId, volunteerId }, select: { questionId: true, values: true } })
    if (!storedAnswersComplete(asked, new Map(stored.map((a) => [a.questionId, a.values])))) return refuse("incomplete")
  }
  const org = settings.organization
  const conventionAsked = eventAsksConvention(settings, org)
  if (conventionAsked && charter?.hash !== hashCharterText(resolveCharterText(org?.volunteerCharter, org?.hasOrgInsurance))) return refuse("convention")

  let planned
  try {
    planned = await planSignupPlacements(tx, {
      eventId, volunteerId, shiftIds: [shiftId], current, proven: true, notPending: {}, hiddenRoles: new Set(),
      overlapsAllowed: settings.overlapsAllowed,
      // As through a share link (#1386): a full shift is refused, never a waitlist entry.
      viaShiftShareLink: true,
    })
    await judgeSignupWorkload(tx, {
      eventId, volunteerId, workloadGate, placements: planned.placements, liveNow: planned.liveNow,
      proven: true, createdNow: false, birthDateValue: member.birthDate ?? undefined,
    })
  } catch (e) {
    if (e instanceof ShiftFullError) return refuse("full")
    if (e instanceof OverlapError) return refuse("overlap")
    if (e instanceof RoleLimitError) return refuse("role_limit")
    if (e instanceof SignupWorkloadError) return refuse("workload")
    if (e instanceof AssignedOnlyError) return refuse("closed")
    throw e
  }
  // A free place while someone waits: the waitlist's own offer has not gone out yet. It comes first.
  if (await tx.registration.count({ where: { shiftId, status: "waiting" } }) > 0) return refuse("waitlist")

  const status = planned.placements[0].placement.status === "requested" ? "requested" : "active"
  const created = await tx.registration.create({
    data: {
      eventId, shiftId, volunteerId, status,
      source: "replacement_call",
      phone,
      ...registrationToken.data(input.token),
      charterAcceptedHash: conventionAsked ? charter!.hash : null,
      charterAcceptedAt: conventionAsked ? charter!.at : null,
    },
    select: { id: true },
  })
  await clearShiftDeclines(tx, volunteerId, [shiftId])
  return { ok: true, status, registrationId: created.id, created: true }
}

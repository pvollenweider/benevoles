// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Prisma } from "@/generated/prisma/client"
import { BOOKED_STATUSES, COMMITTED_STATUSES, ShiftFullError, lockShifts, planPlacement } from "@/lib/registration-capacity"
import { placementCounts, type PlacementCountsDb } from "@/lib/signup-placement-counts"
import { findOverlap, pastShiftRefusal, type SignupRefusal } from "@/lib/signup-eligibility"
import { RoleLimitError, roleLimitBreaches, roleLimits } from "@/lib/role-limit"
import { assignedOnlyRoles, asksAssignedOnly } from "@/lib/role-assignment"
import { overlapConflict, type SignupConflict } from "@/lib/signup-conflict"
import { shiftShareStartedRefusal } from "@/lib/shift-share-links"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { notOpenYetMessage, shiftOpenForSignup, shiftOpensOn } from "@/lib/registration-window"
import { judgeDutyChange, lockWorkloadShared, readWorkloadGate, readWorkloadPerson, withPlaceNames, WorkloadRefusalError } from "@/lib/workload-guard"
import type { DutyShift, WorkloadPerson } from "@/lib/workload-policy"

/**
 * The sign-up transaction's checks under lock (#1777 step 4, #1921), out of the public route so the
 * sign-up to a series of dates runs exactly the same ones: the locks in the usual order (workload,
 * shifts; the caller locks the member), the shifts read again under their lock, then duplicate,
 * overlap, limit per poste, places and workload protection. Writing stays with each caller: the
 * public form has its own paths (confirmation by email, personal link, answers). Server only.
 */

export type SignupTx = Prisma.TransactionClient

/** How long a sign-up waits for its locks before answering « réessaie » (AUTHZ-04). */
export const SIGNUP_LOCK_TIMEOUT_MS = 3000

/** The proof of the address read before the transaction no longer holds under the member lock. */
export class StaleProofError extends Error {
  constructor() {
    super("Proof of address changed before the member lock")
  }
}

/** A refusal decided under the lock, answered as it is. */
export class SignupRefusalError extends Error {
  constructor(readonly refusal: SignupRefusal) {
    super(refusal.body.error)
  }
}

/** Already on one of the shifts, with proof of the address: the precise answer (#285, #1047). */
export class DuplicateError extends Error {
  constructor(readonly volunteerId: string) {
    super("Already registered on one of the shifts")
  }
}

/** A role made assigned-only by the organisation (#1145) while the sign-up ran, seen under the lock. */
export class AssignedOnlyError extends Error {
  constructor() {
    super("Shift of a role assigned by the organisation only")
  }
}

export class OverlapError extends Error {
  constructor(readonly label: string | null) {
    super(`Overlaps ${label}`)
  }
}

/**
 * A sign-up the workload protection refuses (#1171). Detailed only when the findings say nothing
 * about the address's other registrations (Codex, PR 1): with proof of the address, or when every
 * finding comes from the shifts submitted alone. Times and durations only, never a shift's label.
 */
export class SignupWorkloadError extends WorkloadRefusalError {
  constructor(
    verdict: ConstructorParameters<typeof WorkloadRefusalError>[0], volunteerId: string, readonly submitted: DutyShift[], readonly proven: boolean,
    readonly person: WorkloadPerson | null = null,
    /** The minor status came from the date typed in this submission, not from the stored record. */
    readonly typedBirthDate = false,
  ) {
    super(verdict, volunteerId)
  }
}

/**
 * The submitted shifts read again under their lock (AUTHZ-05): status, capacity, options and hours
 * as they are now, on top of what was read before. Null when one is no longer open on this event.
 */
export async function currentShifts<S extends { id: string }>(tx: SignupTx, eventId: string, shifts: S[]) {
  const rows = await tx.shift.findMany({
    where: { id: { in: shifts.map((s) => s.id) }, eventId },
    select: { id: true, status: true, capacity: true, waitlistEnabled: true, requiresApproval: true, date: true, startTime: true, endTime: true, label: true, roleName: true, minAge: true, overlapAllowed: true, mealOnTheGo: true, placeId: true },
  })
  const byId = new Map(rows.map((r) => [r.id, r]))
  if (shifts.some((s) => byId.get(s.id)?.status !== "open")) return null
  return shifts.map((s) => ({ ...s, ...byId.get(s.id)! }))
}

export type CurrentShift<S extends { id: string }> = NonNullable<Awaited<ReturnType<typeof currentShifts<S>>>>[number]

/**
 * First step under the transaction: the workload protection's shared lock and its policy (#1171),
 * a bounded wait for the locks (AUTHZ-04), the shifts locked (and the extra ones, a pending request's
 * places), then read again (AUTHZ-05). Refuses a shift no longer open, a share link's shift already
 * started (#1386), a shift already over and a shift beyond the rolling window (#1922).
 */
export async function lockSignupShifts<S extends { id: string }>(tx: SignupTx, input: {
  eventId: string
  shifts: S[]
  /** Every shift to lock: the selection, and the places of a pending request it replaces (#1253). */
  lockIds: string[]
  shiftShareLink: { shiftId: string } | null
  timeZone: string
  /** A replacement call (#1927), asked by the organiser: the rolling window doesn't apply. */
  beyondWindow?: boolean
}) {
  const { eventId, shifts, lockIds, shiftShareLink, timeZone } = input
  // Workload protection (#1171): its shared lock first, then the policy as it is now.
  await lockWorkloadShared(tx, eventId)
  const workloadGate = await readWorkloadGate(tx, eventId)
  // Contention (AUTHZ-04): a sign-up that can't get the locks soon gives up with a clean
  // « réessaie » answer (busy), long before the transaction's own timeout.
  await tx.$queryRaw`SELECT set_config('lock_timeout', ${`${SIGNUP_LOCK_TIMEOUT_MS}ms`}, true)`
  await lockShifts(tx, [...new Set(lockIds)])
  // The shifts as they are now, under their lock (AUTHZ-05): status, capacity, hours and
  // options read before it may have changed meanwhile (a shift closed, cancelled, shortened).
  const current = await currentShifts(tx, eventId, shifts)
  if (!current) throw new AssignedOnlyError()
  // A shift share link (#1386) stops at the shift's start, not only at its end: checked again
  // under the lock, on the shift as it is now.
  if (shiftShareLink) {
    const linkShift = current.find((s) => s.id === shiftShareLink.shiftId)
    if (linkShift && shiftStartsAt(linkShift, timeZone).getTime() <= Date.now()) {
      throw new SignupRefusalError(shiftShareStartedRefusal(linkShift.label))
    }
  }
  const now = new Date()
  const pastNow = pastShiftRefusal(current, now, timeZone)
  if (pastNow) throw new SignupRefusalError(pastNow)
  // The rolling window (#1922), read after the workload's shared lock: the event route changes it
  // under the exclusive one, so a window shortened meanwhile is the one judged here.
  const windowRows = await tx.$queryRaw<{ openWeeksAhead: number | null }[]>`SELECT "openWeeksAhead" FROM "Event" WHERE id = ${eventId}`
  const openWeeksAhead = input.beyondWindow ? null : windowRows?.[0]?.openWeeksAhead ?? null
  const notYet = openWeeksAhead == null ? undefined : current.find((s) => !shiftOpenForSignup(s.date, now, openWeeksAhead, timeZone))
  if (notYet) throw new SignupRefusalError({ status: 409, body: { error: notOpenYetMessage(notYet.label, shiftOpensOn(notYet.date, openWeeksAhead!)) } })
  return { workloadGate, current }
}

type PlanInput<S extends { id: string }> = {
  eventId: string
  volunteerId: string
  shiftIds: string[]
  current: CurrentShift<S>[]
  /** With proof of the address: every refusal is precise (thrown); without, a conflict (AUTHZ-01). */
  proven: boolean
  /** Registrations of a pending request this sign-up replaces (#1253), left out of the checks. */
  notPending: { id?: { notIn: string[] } }
  /** Roles assigned by the organisation only, known before the lock (#1145). */
  hiddenRoles: Set<string>
  overlapsAllowed: boolean
  /** Through a shift share link (#1386): no waitlist entry. */
  viaShiftShareLink: boolean
}

/**
 * Second step, under the member lock: already on a shift, overlap, limit per poste and places, in
 * that order. Throws a precise refusal with proof of the address; without it, the refusals that come
 * from the address's own registrations are only recorded as a conflict (AUTHZ-01), while the public
 * ones (full, the selection alone over a limit) still throw the same for any address.
 */
export async function planSignupPlacements<S extends { id: string }>(tx: SignupTx, input: PlanInput<S>) {
  const { eventId, volunteerId, shiftIds, current, proven, notPending, hiddenRoles, overlapsAllowed, viaShiftShareLink } = input
  let conflict: SignupConflict | null = null
  const held = await tx.registration.findFirst({
    where: { volunteerId, shiftId: { in: shiftIds }, status: { in: [...BOOKED_STATUSES] }, ...notPending },
    select: { shift: { select: { label: true } } },
  })
  if (held) {
    if (proven) throw new DuplicateError(volunteerId)
    conflict = { kind: "duplicate", shift: held.shift.label }
  }
  const liveNow = await tx.registration.findMany({
    where: { volunteerId, eventId, status: { in: [...COMMITTED_STATUSES] }, ...notPending },
    include: { shift: true },
  })
  // The event's roles assigned by the organisation only (#1145), read again under the shift
  // lock: a role made assigned-only while this sign-up ran is refused here, and an overlap with
  // one of its shifts is not named. The role route writes every shift of the role, the locked
  // ones included, so its change either committed before this read or waits for this sign-up,
  // which then came first, like the registrations kept when the option is set.
  const hiddenNow = assignedOnlyRoles(await tx.shift.findMany({
    where: { eventId, status: { not: "cancelled" }, assignedOnly: true },
    select: { roleName: true, assignedOnly: true },
  }))
  if (asksAssignedOnly(current, hiddenNow)) throw new AssignedOnlyError()
  const clashNow = findOverlap(liveNow, current, new Set([...hiddenRoles, ...hiddenNow]), overlapsAllowed)
  if (clashNow) {
    if (proven) throw new OverlapError(clashNow.label)
    // To the owner, by email: their own shift is named, assigned by the organisation or not.
    conflict ??= overlapConflict(liveNow, current, overlapsAllowed)
  }

  // Shifts per volunteer for a role (#466), under the same volunteer lock, so two concurrent
  // sign-ups of one person can't both pass. Every live registration counts, waitlist included.
  const limits = roleLimits(await tx.shift.findMany({
    where: { eventId, roleName: { in: [...new Set(current.map((s) => s.roleName))] }, maxPerVolunteer: { not: null } },
    select: { roleName: true, maxPerVolunteer: true },
  }))
  if (limits.size > 0) {
    // The selection alone over the limit: the same answer for any address.
    const [own] = roleLimitBreaches(current, [], limits)
    if (own) throw new RoleLimitError(own)
    const heldOfRoles = await tx.registration.findMany({
      where: { volunteerId, eventId, status: { in: [...BOOKED_STATUSES] }, shift: { roleName: { in: [...limits.keys()] } }, ...notPending },
      select: { shift: { select: { roleName: true } } },
    })
    const [breach] = roleLimitBreaches(current, heldOfRoles.map((h) => h.shift), limits)
    if (breach) {
      if (proven) throw new RoleLimitError(breach)
      conflict ??= { kind: "role_limit", roleName: breach.roleName, max: breach.max }
    }
  }
  // Places first, for every shift (a full one is refused whatever the address), then created
  // only when nothing stands in the way.
  const placements: { shift: CurrentShift<S>; placement: Exclude<ReturnType<typeof planPlacement>, { status: "full" }> }[] = []
  // Two queries for the whole selection, not two per shift (#1838): the shifts stay locked
  // while they run, and a large selection must not hold them for seconds.
  const { occupiedByShift, maxWaitingByShift } = await placementCounts(tx as unknown as PlacementCountsDb, current.map((s) => s.id), notPending)
  for (const shift of current) {
    const placement = planPlacement({
      capacity: shift.capacity,
      occupied: occupiedByShift.get(shift.id) ?? 0,
      // Through a shift share link (#1386), no waitlist entry: a full shift is refused, the
      // same « complet » answer as a full shift without a waitlist.
      waitlistEnabled: viaShiftShareLink ? false : shift.waitlistEnabled,
      maxWaitingPosition: maxWaitingByShift.get(shift.id) ?? null,
      requiresApproval: shift.requiresApproval,
    })
    if (placement.status === "full") throw new ShiftFullError(shift.id, shift.label)
    placements.push({ shift, placement })
  }
  return { conflict, placements, liveNow }
}

/**
 * Third step: the workload protection (#1171) on what this sign-up would commit. Without proof of
 * the address, the selection alone is judged first, with only the birth date typed now, as for a
 * new address; a refusal it gives is the public, detailed one. Then the whole resulting schedule,
 * under the volunteer lock: what fails there comes from the address's own schedule or record, a
 * conflict without proof (returned), a refusal with it (thrown).
 */
export async function judgeSignupWorkload<S extends { id: string }>(tx: SignupTx, input: {
  eventId: string
  volunteerId: string
  workloadGate: Awaited<ReturnType<typeof readWorkloadGate>>
  placements: Awaited<ReturnType<typeof planSignupPlacements<S>>>["placements"]
  liveNow: Awaited<ReturnType<typeof planSignupPlacements<S>>>["liveNow"]
  proven: boolean
  createdNow: boolean
  birthDateValue: Date | undefined
}): Promise<SignupConflict | null> {
  const { eventId, volunteerId, workloadGate, placements, liveNow, proven, createdNow, birthDateValue } = input
  const committedNow = placements.filter((p) => p.placement.status === "active" || p.placement.status === "requested").map((p) => p.shift)
  const added: DutyShift[] = workloadGate.kind !== "off" && committedNow.length > 0 ? await withPlaceNames(tx, committedNow) : []
  if (!proven && added.length > 0) {
    const typed: WorkloadPerson = { birthDate: birthDateValue ?? null }
    const own = judgeDutyChange(workloadGate, [], { add: added }, typed)
    if (!own.ok) throw new SignupWorkloadError(own, volunteerId, added, false, typed, true)
  }
  // Workload protection (#1171), on the whole resulting schedule, under the volunteer lock:
  // the places and requests this sign-up would create (a waitlist entry is no mission yet)
  // next to those already held. Judged before anything is written, conflict or not.
  if (added.length > 0) {
    const before: DutyShift[] = await withPlaceNames(tx, liveNow.filter((r) => r.shift.status !== "cancelled").map((r) => r.shift))
    // The stored birth date wins; without one, the date typed now (#1171, lot 2: minors). The
    // person's own limits come from their record.
    const stored = await readWorkloadPerson(tx, eventId, volunteerId)
    const person = { ...stored, birthDate: stored.birthDate ?? birthDateValue ?? null }
    const verdict = judgeDutyChange(workloadGate, before, { add: added }, person)
    if (!verdict.ok) {
      // Without proof, the selection alone passed above: what fails comes from the address's
      // own schedule or record (AUTHZ-01), told to its owner only.
      if (!proven) return { kind: "workload" }
      throw new SignupWorkloadError(verdict, volunteerId, added, !createdNow, person, !stored.birthDate)
    }
  }
  return null
}

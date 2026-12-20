// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { prisma } from "./prisma"

/**
 * Shared rules for placing registrations on a shift under concurrency (#264).
 *
 * Every decision that depends on how many people already hold a spot (register as active vs
 * waitlist, which waitlist position, whether a freed spot can be offered) runs inside an
 * interactive transaction that first locks the shift rows with `lockShifts` — so two requests
 * racing for the last spot are serialized per shift instead of both reading "one spot left".
 * Duplicate live registrations are additionally blocked by the partial unique index
 * Registration_shift_volunteer_live_key; `isUniqueViolation` maps it to a clean 409.
 */

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]

/** Statuses of a registration that still exists from the volunteer's point of view. */
export const LIVE_STATUSES = ["active", "waiting", "offered", "requested"] as const

/**
 * Statuses that still exist from the organisation's point of view, the provisional reservation of
 * a public sign-up waiting for its email confirmation included (#1253). The volunteer-facing
 * pages keep using LIVE_STATUSES: no personal link is sent before the confirmation.
 */
export const BOOKED_STATUSES = [...LIVE_STATUSES, "unconfirmed"] as const

/**
 * Statuses that hold a spot out of `capacity`. "offered" counts: the spot is reserved for the
 * waitlisted volunteer until they confirm or the offer expires, so a new sign-up can't take it.
 * "requested" counts too (#484): a request waiting for the organizer's decision keeps its spot,
 * so the last place can't collect unlimited requests; a refusal frees it.
 * "unconfirmed" is the provisional reservation of a public sign-up waiting for its email
 * confirmation (#1253): it holds the place exactly like a confirmed one, so nothing is oversold
 * before the click.
 */
export const OCCUPYING_STATUSES = ["active", "offered", "requested", "unconfirmed"] as const

/**
 * Registrations that commit the volunteer to the shift's hours, for the overlap check: a
 * confirmed place, a pending request (#484), or a provisional reservation waiting for its email
 * confirmation (#1253, counted like an active place for the workload and role limits too). The
 * waitlist doesn't: it isn't a place yet.
 */
export const COMMITTED_STATUSES = ["active", "requested", "unconfirmed"] as const

/**
 * The committed registrations whose volunteer is emailed about a shift change: a provisional
 * reservation (#1253) is not told before its confirmation, and a waitlist offer is no mission yet.
 */
export const NOTIFIED_COMMITTED_STATUSES = ["active", "requested"] as const

/**
 * Row-locks the given shifts until the end of the transaction. Ordered by id so two
 * transactions locking overlapping sets always acquire them in the same order (no deadlock).
 */
export async function lockShifts(tx: Pick<Tx, "$queryRaw">, shiftIds: string[]): Promise<void> {
  if (shiftIds.length === 0) return
  // The events first (#1852), as every other path takes them: a registration's foreign key takes
  // this same KEY SHARE lock on its event, and taking it after the shifts crossed the sector
  // changes, which lock the event FOR UPDATE and then write its shifts. KEY SHARE never waits for
  // an ordinary update of the event (title, dates), only for one that locks it FOR UPDATE.
  await tx.$queryRaw`SELECT e.id FROM "Event" e WHERE e.id IN (SELECT "eventId" FROM "Shift" WHERE id = ANY(${shiftIds}::text[])) ORDER BY e.id FOR KEY SHARE`
  await tx.$queryRaw`SELECT id FROM "Shift" WHERE id = ANY(${shiftIds}::text[]) ORDER BY id FOR UPDATE`
}

export type Placement =
  | { status: "active" }
  | { status: "requested" }
  | { status: "waiting"; waitingPosition: number }
  | { status: "full" }

/** Where a new registration goes, given the shift's state read under lock. */
export function planPlacement(input: {
  capacity: number
  occupied: number
  waitlistEnabled: boolean
  maxWaitingPosition: number | null
  /** The shift is « Sur validation » (#484): a free spot becomes a request, not a place. */
  requiresApproval?: boolean
}): Placement {
  if (input.occupied < input.capacity) return { status: input.requiresApproval ? "requested" : "active" }
  if (!input.waitlistEnabled) return { status: "full" }
  return { status: "waiting", waitingPosition: (input.maxWaitingPosition ?? 0) + 1 }
}

/** Whether a freed spot can be offered to the next person on the waitlist. */
export function canOfferSpot(input: { capacity: number; occupied: number; shiftStatus: string }): boolean {
  return input.shiftStatus !== "cancelled" && input.occupied < input.capacity
}

/** Postgres: lock_timeout reached, deadlock detected, serialization failure. */
const CONTENTION_SQLSTATES = new Set(["55P03", "40P01", "40001"])

/**
 * A transaction that gave up because of contention (AUTHZ-04), so rolled back: Prisma's own
 * transaction timeout or wait (P2028), a write conflict or deadlock (P2034), or a Postgres
 * lock_timeout / deadlock / serialization error, however the driver adapter wraps it.
 */
export function isSignupContention(e: unknown): boolean {
  const seen = new Set<unknown>()
  const visit = (x: unknown, depth: number): boolean => {
    if (typeof x !== "object" || x === null || seen.has(x) || depth > 5) return false
    seen.add(x)
    const o = x as Record<string, unknown>
    for (const key of ["code", "originalCode", "sqlState"]) {
      const v = o[key]
      if (v === "P2028" || v === "P2034" || (typeof v === "string" && CONTENTION_SQLSTATES.has(v))) return true
    }
    return ["meta", "cause", "driverAdapterError"].some((k) => visit(o[k], depth + 1))
  }
  return visit(e, 0)
}

export function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002"
}

export class ShiftFullError extends Error {
  constructor(readonly shiftId: string, readonly label: string) {
    super(`Shift ${shiftId} is full`)
  }
}

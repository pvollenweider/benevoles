// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { LIVE_STATUSES, OCCUPYING_STATUSES, COMMITTED_STATUSES } from "./registration-capacity"

/**
 * What a volunteer withdrawing one of their registrations from the personal page does, per
 * status. Every live registration shown on /my can be withdrawn with the personal link, the
 * waitlist included: a waitlist entry the volunteer can see but not leave would keep them
 * receiving offers they no longer want.
 *
 * Pure (no Prisma at runtime, no zod): shared by the DELETE route, the /my page and the public
 * event page (their words: withdraw-texts.ts); the DELETE body schema is in volunteer-withdraw-schema.ts (#773).
 */

/** Statuses a volunteer can withdraw with their personal link: every live one. */
export const WITHDRAWABLE_STATUSES = LIVE_STATUSES

export type WithdrawPlan = {
  /**
   * The registration held a spot out of `capacity` (a place, a pending request, or a spot
   * offered from the waitlist): once withdrawn, it goes to the next person on the waitlist.
   * A plain waitlist entry holds none: leaving frees nothing, later entries just move up.
   */
  releasesSpot: boolean
  /**
   * Whether this withdrawal tells the organization's admins and the role's sector leaders
   * (#559): only a confirmed place or a pending request, since those are what the organizer
   * was relying on. Leaving the waitlist or declining an offer needs no one told.
   */
  notifiesOrganizers: boolean
}

/** The plan for withdrawing a registration in this status, or null if it can't be withdrawn. */
export function planVolunteerWithdraw(status: string): WithdrawPlan | null {
  if (!(WITHDRAWABLE_STATUSES as readonly string[]).includes(status)) return null
  return {
    releasesSpot: (OCCUPYING_STATUSES as readonly string[]).includes(status),
    notifiesOrganizers: (COMMITTED_STATUSES as readonly string[]).includes(status),
  }
}

/**
 * The optional « Un mot pour … ? » left with a withdrawal (#559): delivered through
 * the outbox, never stored on the registration, the event log, exports or the archive — see
 * src/lib/retention.ts, "Emails en file d'envoi".
 */
export const WITHDRAWAL_MESSAGE_MAX = 300

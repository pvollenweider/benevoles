// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Pure eligibility rule for permanently deleting a member record (#667, owner decision): a
 * record can be deleted when it is inactive AND has no registration at all, whatever the status
 * (active, waiting, offered, requested, cancelled, refused, deleted — "deleted" here means a
 * cancelled Registration row, kept for history; nothing database-wide is ever named "deleted"
 * registration status in this codebase, but the issue's own wording covers whatever status a row
 * can hold). A merged tombstone (#600, `mergedIntoId` set) is never offered either: it has no
 * registrations of its own (merge reassigns them all) but is deleted by the daily cleanup once its retention delay has passed instead, so
 * deleting it by hand would race that cron for nothing.
 *
 * Bulk deletion (#1305) reuses this same rule through the `allowActive` option: the only
 * difference is that an active record with no registration is deletable there, since the explicit
 * confirmation of the selection replaces the deactivation step. The exclusions (registrations,
 * merged tombstone) stay identical. See src/lib/member-bulk-deletion.ts.
 *
 * Deliberately pure (no Prisma import): used both server-side (the route, via
 * member-deletion-data.ts) and client-side (MembersManager, the member page) to show the same
 * reason in words without a round trip. See CLAUDE.md: a Prisma import here would break Turbopack
 * for every client component that imports this module.
 */

/** Why a member can't be deleted: the code of a sentence (`delete.blocked` of memberActivity, `deletion` of memberAnswers). */
export type MemberDeletionReason = "tombstone" | "active" | "hasRegistrations"

export type MemberDeletionEligibility =
  | { eligible: true }
  | { eligible: false; reason: MemberDeletionReason }

export interface MemberDeletionSubject {
  active: boolean
  mergedIntoId: string | null
}

export interface MemberDeletionOptions {
  /**
   * Bulk deletion (#1305, owner decision): the explicit confirmation of « Supprimer la sélection »
   * replaces the deactivation step, so an active record with no registration can go too. Never
   * used by the single-member action, which still requires an inactive record.
   */
  allowActive?: boolean
}

/**
 * The rule itself. `registrationCount` must count every Registration row of the member, every
 * status included — the caller must not pre-filter by status.
 */
export function memberDeletionEligibility(
  member: MemberDeletionSubject,
  registrationCount: number,
  options: MemberDeletionOptions = {},
): MemberDeletionEligibility {
  if (member.mergedIntoId) return { eligible: false, reason: "tombstone" }
  if (member.active && !options.allowActive) return { eligible: false, reason: "active" }
  if (registrationCount > 0) return { eligible: false, reason: "hasRegistrations" }
  return { eligible: true }
}

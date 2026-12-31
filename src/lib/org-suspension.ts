// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Suspension of an organisation for abuse (#810): a state of its own, distinct from a plain
 * deactivation and from the future deactivation for inactivity (#811).
 *
 * A suspended organisation is also inactive (`active: false`), so every existing guard applies at
 * once: no sign-in, no public page, no registration, no email or push (#814, its queued emails
 * cancelled in the same transaction). On top of that:
 * - it is never reactivated by « Réactiver » (here) nor by any self-service flow (#811): the
 *   suspension has to be lifted explicitly first, by the super admin;
 * - it is never erased by the nightly cleanup (data kept for the investigation): only the super
 *   admin's explicit deletion removes it.
 *
 * Pure: the route applies the result. Prisma-free, OrgDetail and OrgsManager read the state.
 */

export const SUSPENSION_REASON_MIN = 3
export const SUSPENSION_REASON_MAX = 500

export type OrgState = {
  active: boolean
  suspendedAt: Date | string | null
  /** #810: an active organisation missing a grant is awaiting validation. Absent = granted. */
  publicationApprovedAt?: Date | string | null
  outboundEmailApprovedAt?: Date | string | null
}

export type OrgStatus = "active" | "pending" | "inactive" | "suspended"

export function orgStatus(org: OrgState): OrgStatus {
  if (org.suspendedAt) return "suspended"
  if (!org.active) return "inactive"
  return org.publicationApprovedAt === null || org.outboundEmailApprovedAt === null ? "pending" : "active"
}

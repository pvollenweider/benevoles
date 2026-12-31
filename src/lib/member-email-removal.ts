// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Modifier le membre » corrects an address but never removes it (#1587). Removing one would need
 * its own rules (links already sent, pending sends, how the member gets a new link), so both the
 * form and PATCH /api/admin/members/[id] refuse an emptied address on a member who has one. A member
 * who already has no address stays editable.
 */

/** True when a saved address would be emptied. Pure. */
export function emailRemovalRefused(saved: string | null | undefined, typed: string | null | undefined): boolean {
  return Boolean(saved?.trim()) && !typed?.trim()
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * What a refused answer of GET /api/public/availability/[token] means for the page « Mes
 * disponibilités ». Pure. A server error (a deployment, a database hiccup) is a page to load
 * again: it must never tell the volunteer that their link is dead and to ask for another one.
 */
export type AvailabilityLinkFailure = "not_found" | "too_many" | "unavailable"

export function availabilityLinkFailure(status: number): AvailabilityLinkFailure {
  if (status === 429) return "too_many"
  if (status >= 500) return "unavailable"
  return "not_found"
}

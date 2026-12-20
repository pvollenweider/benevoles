// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Whether a new order sent by an admin screen still matches what is in the database (#1858), so
 * a reorder route can refuse a stale list with 409 « rechargez la page » instead of half applying
 * it: an item missing from the list would keep its old position among the new ones.
 *
 * - `exact`: the list holds every live item once, and nothing else (pages, questions).
 * - `covers`: the list holds every live item once; a name no live row carries is allowed and
 *   changes nothing (postes, which exist only through their shifts).
 */
export function orderMatchesLive(sent: readonly string[], live: Iterable<string>, mode: "exact" | "covers"): boolean {
  const sentSet = new Set(sent)
  if (sentSet.size !== sent.length) return false
  const liveSet = new Set(live)
  for (const item of liveSet) if (!sentSet.has(item)) return false
  return mode === "covers" || sentSet.size === liveSet.size
}

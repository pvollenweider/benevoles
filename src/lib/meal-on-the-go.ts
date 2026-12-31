// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Repas sur le pouce possible » (#1171, lot 2) is a per-shift setting; the poste panel shows and
 * sets it for all of a poste's live shifts at once. Pure (the panel and its tests read it).
 */

/** The value across a poste's live shifts: on all, on none, or on some only. */
export type PosteMealOnTheGo = "all" | "none" | "some"

export function posteMealOnTheGo(shifts: { roleName: string; status?: string; mealOnTheGo?: boolean | null }[], roleName: string): PosteMealOnTheGo {
  const own = shifts.filter((s) => s.roleName === roleName && s.status !== "cancelled")
  const on = own.filter((s) => !!s.mealOnTheGo).length
  return on === 0 ? "none" : on === own.length ? "all" : "some"
}

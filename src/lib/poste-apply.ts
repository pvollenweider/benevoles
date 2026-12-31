// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"

type Texts = ReturnType<typeof useTranslations<"shiftTimeline">>

/**
 * « Appliquer au poste » from the Frise popover (#1017): the places, the minimum and the label of one
 * shift copied onto the poste's other live shifts, on this day or over the whole event. Shared by the
 * popover (counts, what the button applies, the result) and the route (which shifts it writes).
 * No Prisma here: the popover imports it.
 */

/** « ce jour » (the shift's day) or « tout l'événement » (every day where the poste has shifts). */
export type ApplyScope = "day" | "event"

type ScopedShift = { roleName: string; date: string; status: string }

/** The poste's live shifts the action writes: on `date` only for « ce jour », else all of them. */
export function posteApplyTargets<S extends ScopedShift>(shifts: S[], roleName: string, scope: ApplyScope, date: string): S[] {
  return shifts.filter((s) => s.roleName === roleName && s.status !== "cancelled" && (scope === "event" || s.date === date))
}

/** How many shifts and days a scope covers, said before applying it to the whole event. */
export function posteApplyCount(shifts: ScopedShift[]): { shifts: number; days: number } {
  return { shifts: shifts.length, days: new Set(shifts.map((s) => s.date)).size }
}

/** Whether the poste has shifts on other days than `date`: else one button is enough. */
export function posteSpansOtherDays(shifts: ScopedShift[], roleName: string, date: string): boolean {
  return posteApplyTargets(shifts, roleName, "event", date).some((s) => s.date !== date)
}

/**
 * The label to copy, or undefined to leave every shift's own: only a label typed in this popover
 * (changed since it opened) and not empty. An emptied label means « the poste's name » for this
 * shift only; it never wipes the others' labels.
 */
export function labelToApply(typed: string, atOpening: string, roleName: string): string | undefined {
  const label = typed.trim()
  if (!label || label === roleName || label === atOpening.trim()) return undefined
  return label
}

/** What the action copies, as sent: `minVolunteers` undefined keeps each shift's own, null removes it. */
export type ApplyValues = { capacity: number; minVolunteers?: number | null; label?: string }

/** The sentence under the buttons: what is applied, and what each shift keeps. */
export function applySummary(t: Texts, v: ApplyValues): string {
  const minimum = v.minVolunteers === undefined ? "kept" : v.minVolunteers === null ? "none" : "set"
  return t(`applying.summary.${minimum}${v.label === undefined ? "" : "Label"}`, { capacity: v.capacity, minimum: String(v.minVolunteers ?? ""), label: v.label ?? "" })
}

/** The question asked before applying to the whole event. */
export function confirmQuestion(t: Texts, count: { shifts: number; days: number }): string {
  return t("applying.confirm", { count: count.shifts, days: count.days })
}

/** What the route answers after applying (#1017): shifts and days covered, shifts kept above the places. */
export type ApplyResult = { shifts: number; days: number; keptHigher: number }

/** The result said in the popover once applied. */
export function applyResultMessage(t: Texts, roleName: string, scope: ApplyScope, r: ApplyResult): string {
  const head = t(`applying.done.${scope === "day" ? "day" : r.days > 1 ? "days" : "event"}`, { count: r.shifts, role: roleName, days: String(r.days) })
  return r.keptHigher === 0 ? head : `${head} ${t("applying.keptHigher", { count: r.keptHigher })}`
}

/** The shifts whose label changes: the label differs from theirs. */
export function labelUpdates(shifts: { id: string; label: string }[], label: string | undefined): { id: string; label: string }[] {
  if (label === undefined) return []
  return shifts.filter((s) => s.label !== label).map((s) => ({ id: s.id, label }))
}

/** What one shift receives when the poste is applied: places, minimum and label, each when it changes. */
export type ShiftWriteData = { capacity?: number; minVolunteers?: number | null; label?: string }

/**
 * The writes of « Appliquer au poste », grouped by identical data so the route issues one
 * `updateMany` per group instead of one `update` per shift. A poste with a shift every evening
 * otherwise exceeded the 5 s interactive transaction (Sentry BENEVOLAPP-13). Each shift still
 * receives its places, minimum and label in the same write, so the database's per-row check
 * (minimum ≤ places) holds. Shifts with nothing to change are left out.
 */
export function groupShiftWrites(
  ids: string[],
  capacity: Map<string, number>,
  minVolunteers: Map<string, number | null>,
  label: Map<string, string>,
): { ids: string[]; data: ShiftWriteData }[] {
  const groups = new Map<string, { ids: string[]; data: ShiftWriteData }>()
  for (const id of ids) {
    const data: ShiftWriteData = {
      ...(capacity.has(id) ? { capacity: capacity.get(id) } : {}),
      ...(minVolunteers.has(id) ? { minVolunteers: minVolunteers.get(id) } : {}),
      ...(label.has(id) ? { label: label.get(id) } : {}),
    }
    if (Object.keys(data).length === 0) continue
    // Keys are always added in the same order, and a removed minimum stays `null`: equal data, equal key.
    const key = JSON.stringify(data)
    const group = groups.get(key)
    if (group) group.ids.push(id)
    else groups.set(key, { ids: [id], data })
  }
  return [...groups.values()]
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Pure logic of the admin shifts page (ShiftsManager, #291): event days, time input
 * normalization, role order, rename/delete of a role, grouping and sorting. Kept out of the
 * component so it can be tested on its own.
 */

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"

type ShiftLike = {
  id: string
  roleName: string
  label: string
  date: string
  startTime: string
  status?: string | null
  displayOrder?: number | null
  registrationCount: number
}

function localISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

/** Every calendar day of the event, "YYYY-MM-DD", from start to end inclusive. */
export function eventDates(start: string, end: string): string[] {
  const dates: string[] = []
  const cur = new Date(start + "T00:00:00")
  const last = new Date(end + "T00:00:00")
  while (cur <= last) {
    dates.push(localISO(cur))
    cur.setDate(cur.getDate() + 1)
  }
  return dates
}

/**
 * "9" → "09:00", "9:5" → "09:05". Anything else is kept as typed so the server reports it, instead
 * of being silently changed to a different time: out-of-range values (24, 26, 75 minutes), and
 * every value that is not digits with an optional « :digits » (« 9h30 », « 9.30 », « 9:3x »), which
 * a lenient reading would save as 09:00 or 09:03.
 */
export function normalizeTime(val: string): string {
  const clean = val.trim()
  if (!clean) return ""
  const parts = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(clean)
  if (!parts) return clean
  const hours = Number(parts[1])
  const minutes = parts[2] === undefined ? 0 : Number(parts[2])
  if (hours > 23 || minutes > 59) return clean
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
}

/** "samedi 1er juin". */
export function fmtLongDate(iso: string): string {
  return dateText(new Date(iso + "T00:00:00Z"), currentLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
}

const active = <S extends ShiftLike>(shifts: S[]) => shifts.filter((s) => s.status !== "cancelled")

/** Roles in their display order (first shift's displayOrder), cancelled shifts ignored. */
export function roleOrder(shifts: ShiftLike[]): string[] {
  return [...new Set(
    [...active(shifts)].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)).map((s) => s.roleName),
  )]
}

/** The list with the item at `from` moved to `to` (drag and drop). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** Shifts with displayOrder set from a role order (role index × 100), as the server does. */
export function applyRoleOrder<S extends ShiftLike>(shifts: S[], order: string[]): S[] {
  return shifts.map((s) => {
    const idx = order.indexOf(s.roleName)
    return idx >= 0 ? { ...s, displayOrder: idx * 100 } : s
  })
}

/** Shifts after renaming a role; a label equal to the old role name follows it. */
export function renameRole<S extends ShiftLike>(shifts: S[], oldName: string, newName: string): S[] {
  return shifts.map((s) => (s.roleName === oldName ? { ...s, roleName: newName, label: s.label === oldName ? newName : s.label } : s))
}

/** Active shifts grouped by day. */
export function activeShiftsByDay<S extends ShiftLike>(shifts: S[]): Record<string, S[]> {
  return active(shifts).reduce<Record<string, S[]>>((acc, s) => {
    ;(acc[s.date] ??= []).push(s)
    return acc
  }, {})
}

/** Active shifts sorted by day, then role order, then start time. */
export function sortShifts<S extends ShiftLike>(shifts: S[]): S[] {
  return [...active(shifts)].sort((a, b) =>
    a.date.localeCompare(b.date) || (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.startTime.localeCompare(b.startTime),
  )
}

export type ShiftListStatus = "open" | "full" | "closed"

/**
 * The one status of a row in the list view: « Fermé » for a closed shift, « Complet » once its
 * places are taken (even while it is still stored as open, which used to show « Ouvert » next to
 * « Complet »), « Ouvert » otherwise.
 */
export function shiftListStatus(s: { status?: string | null; registrationCount: number; capacity: number }): ShiftListStatus {
  if (s.status === "closed") return "closed"
  if (s.status === "full" || s.registrationCount >= s.capacity) return "full"
  return "open"
}

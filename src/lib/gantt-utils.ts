// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readerTexts } from "@/i18n/current"
import { clockText, shortDuration } from "@/i18n/clock"

export type GanttShow = { name: string; date: string; startTime: string; endTime: string }

/**
 * A name as it must print: each part trimmed, inner whitespace runs collapsed. Stored data keeps
 * the volunteer's own spacing; only the displayed name is normalised (#1444), so a first name with
 * a trailing space or a last name typed with two spaces never renders « Michel  ANDRÉ ».
 */
export function normalizeName(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ")
}

/** « Prénom Nom », normalised, or the part that exists. */
export function personName(person: { firstName?: string | null; lastName?: string | null }): string {
  return [normalizeName(person.firstName), normalizeName(person.lastName)].filter(Boolean).join(" ")
}

export function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number)
  return h * 60 + m
}

// "HH:MM" or "H:MM", complete — not a prefix someone's still typing ("1", "14:", "14:0"). Guards
// the two default-end-time callers below (ShiftsManager's shift form, EventForm's show/spectacle
// form), which both recompute a default end time on every keystroke of the start field: without
// this check, addMinutes() ran on partial input too — "1".split(":") -> ["1"], Number(undefined)
// is NaN, producing an end time of "NaN:NaN" while still typing the start time (#234).
export function isCompleteTime(time: string): boolean {
  return /^\d{1,2}:\d{2}$/.test(time)
}

// Wall-clock "HH:MM" `minutes` after `time`, wrapping at midnight. Only meaningful for a
// complete time — callers should check isCompleteTime(time) first.
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number)
  const total = h * 60 + m + minutes
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`
}

// End times at or before their start time are overnight (e.g. 23:00 → 00:00)
export function toMinEnd(end: string, start: string): number {
  const e = toMin(end), s = toMin(start)
  return e <= s ? e + 1440 : e
}

/**
 * The end time to show once the start of a shift is changed to `newStart` (#1024). `anchor` is the
 * start and end the end was set against: the saved shift, the end the organiser typed, or the
 * default end once filled. It is not moved on each keystroke of the start, so the result only
 * depends on where the start lands.
 *
 * The end is kept when it is still after the new start on the same day, and also when it already
 * ran into the next day: a 22:00–02:00 shift still ends at 02:00 when its start moves to 23:00 or
 * 21:00. An end that would only pass midnight because the start moved past it (10:00–11:00 moved
 * to 14:00), or that equals the new start, becomes one hour after the start, as for a new shift.
 */
export function endAfterStartChange(anchor: { start: string; end: string }, newStart: string): string {
  if (!isCompleteTime(anchor.end)) return addMinutes(newStart, 60)
  const end = toMin(anchor.end), start = toMin(newStart)
  if (end > start) return anchor.end
  const wasOvernight = isCompleteTime(anchor.start) && toMinEnd(anchor.end, anchor.start) >= 1440
  return wasOvernight && end !== start ? anchor.end : addMinutes(newStart, 60)
}

/**
 * Start and end minutes of a show (or any timed item) on its day's axis: an end at or before the
 * start is the next day (« Bal populaire » 21:00–01:00 ends at 1500, not 60), so its band spans
 * the four hours instead of collapsing to a sliver. `toMin(end) - toMin(start)` went negative.
 */
export function showSpan(show: { startTime: string; endTime: string }): { start: number; end: number } {
  return { start: toMin(show.startTime), end: toMinEnd(show.endTime, show.startTime) }
}

// Minutes since the start of the day as a wall-clock time. The clock wraps at
// midnight (1440 -> 00:00, 1560 -> 02:00) and never goes negative.
export function fromMin(n: number): string {
  const wrapped = ((Math.round(n) % 1440) + 1440) % 1440
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`
}

// True for a shift that runs past midnight (end at or before start, e.g. 22:00 to 02:00).
export function isOvernight(start: string, end: string): boolean {
  return toMin(end) <= toMin(start)
}

// A shift that carries on into the next morning (end after 00:00). An end at exactly
// midnight is the end of the same day and is not flagged.
export function crossesMidnight(start: string, end: string): boolean {
  return isOvernight(start, end) && toMin(end) > 0
}

// Hour label of an axis position given in hours since the start of the day: the
// clock starts again at zero after midnight (24 -> "00h").
export function hourLabel(h: number): string {
  return clockText(h, 0, { pad: true })
}

// A stored time as a wall clock "HH:MM". Legacy data may hold hours past midnight written as
// 24:00, 25:30 or 26:00 (on the shift's date): they are read modulo 24, so 25:30 shows as 01:30.
// The stored value keeps its meaning for the minute arithmetic (toMin/toMinEnd).
export function clockTime(t: string): string {
  const [h, m = "00"] = t.split(":")
  const hour = Number.parseInt(h, 10)
  if (Number.isNaN(hour)) return t
  return `${String(((hour % 24) + 24) % 24).padStart(2, "0")}:${m}`
}

// "HH:MM–HH:MM" for lists, with the clock read modulo 24 and a note when the shift
// runs past midnight ("22:00–02:00 (jusqu'au lendemain)").
export function fmtRange(start: string, end: string): string {
  const clock = clockTime
  const range = `${clock(start)}–${clock(end)}`
  return crossesMidnight(start, end) ? `${range} ${readerTexts({ fr: "(jusqu'au lendemain)", en: "(next day)" })}` : range
}

export function fmt(t: string): string {
  const [hRaw, m] = t.split(":")
  // Legacy data may hold hours above 23 (24:00, 26:00): clockText reads them modulo 24.
  return clockText(Number.parseInt(hRaw, 10), Number(m), { pad: true })
}

// A duration in hours (e.g. a volunteer's planned shift time) as "3h" / "3h30" — never a
// decimal ("3.5h"), matching the HH:MM-derived formatting fmt() uses for a wall-clock time.
export function fmtHours(totalHours: number): string {
  const totalMinutes = Math.round(totalHours * 60)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return shortDuration(h, m)
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n))
}

/**
 * Column widths of the Gantt, in percent of the table width (#923). The table is laid out with
 * `table-layout: fixed; width: 100%`, so the time axis is scaled to the page instead of every
 * 15-minute slot claiming a minimum width: a long day (08:00 to 02:00 is 72 slots) used to push
 * the table past the right edge of the page and of the screen preview, cutting the evening off.
 * The role and label columns keep a fixed share; the slots split the rest equally.
 *
 * Lives here, below both the full export and the printable sheets, so the dense-day rule
 * (`day-sheet-bands.ts`) can read it without importing the export module back.
 */
export function ganttColumnWidths(slotCount: number, hasLabel: boolean): { role: number; label: number | null; slot: number } {
  const role = hasLabel ? 9 : 11
  const label = hasLabel ? 10 : null
  const slot = slotCount > 0 ? Math.floor(((100 - role - (label ?? 0)) / slotCount) * 10000) / 10000 : 0
  return { role, label, slot }
}

// A new shift for an *existing* role must join that role's own displayOrder (shared per role —
// see reorder-roles/route.ts), not a hardcoded 0 default: a role's position on the timeline is
// derived from the minimum displayOrder across its own shifts, so a stray 0 on a freshly added
// shift silently dragged the whole role back to the front every time one was added to it (#215).
//
// A genuinely new role has nothing to inherit — it appends after the highest displayOrder in use
// (matching reorder-roles/route.ts's own index*100 spacing), landing at the *end* of a manually
// sorted list instead of jumping to the front. `fallback` only applies when there are no existing
// shifts at all yet (the very first shift of the very first role — nothing to append after).
export function resolveNewShiftDisplayOrder(
  existingShifts: { roleName: string; displayOrder: number }[],
  roleName: string,
  fallback: number,
): number {
  const ownRole = existingShifts.find((s) => s.roleName === roleName)
  if (ownRole) return ownRole.displayOrder
  if (existingShifts.length === 0) return fallback
  return Math.max(...existingShifts.map((s) => s.displayOrder)) + 100
}

// Greedy interval-graph coloring: overlapping items (same post, same time) get
// distinct lane indices so the timeline can render them on separate sub-rows
// instead of stacking them on top of each other.
export type LaneItem = { id: string; startTime: string; endTime: string }
export function assignLanes(items: LaneItem[]): { lane: Record<string, number>; count: number } {
  const sorted = [...items].sort((a, b) => toMin(a.startTime) - toMin(b.startTime))
  const laneEnds: number[] = []
  const lane: Record<string, number> = {}
  for (const it of sorted) {
    const start = toMin(it.startTime)
    const end   = toMinEnd(it.endTime, it.startTime)
    let idx = laneEnds.findIndex(e => e <= start)
    if (idx === -1) { idx = laneEnds.length; laneEnds.push(end) }
    else laneEnds[idx] = end
    lane[it.id] = idx
  }
  return { lane, count: laneEnds.length || 1 }
}

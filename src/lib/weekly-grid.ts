// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { csvDocument } from "./data-export"
import type { EventKind } from "./event-kind"
import { weekGridTexts } from "./week-grid-answer"

const say = weekGridTexts("benevolat")
import { normalizeName } from "./gantt-utils"
import { effectiveMinimum } from "./staffing"
import { compareCodeUnits } from "./sort-order"

/**
 * The week at a glance (#1507): one grid per calendar week (its days with a shift only), the days as
 * columns and each poste's time ranges as rows, a cell holding the confirmed volunteers of that
 * shift and how full it is. Built for weekly permanences, where seven daily sheets hid the week.
 * Pure: the printable sheet (print-sheets.ts) and the CSV route both read this grid.
 */

export type WeekGridVolunteer = { firstName: string; lastName: string }

export type WeekGridShift = {
  roleName: string
  label: string
  /** "YYYY-MM-DD": the day the shift starts, so a night shift stays on its first day. */
  date: string
  startTime: string
  endTime: string
  capacity: number
  minVolunteers?: number | null
  displayOrder?: number
  registrations: WeekGridVolunteer[]
}

/** One day of one row: the shift (several when two identical ones exist), its names and its fill. */
export type WeekCell<S extends WeekGridShift = WeekGridShift> = {
  shifts: S[]
  /** « Prénom N. », sorted by first name. */
  names: string[]
  registered: number
  capacity: number
  /** Highest minimum among the shifts below theirs, or null. Full cells are never marked. */
  belowMinimum: number | null
}

export type WeekRow<S extends WeekGridShift = WeekGridShift> = {
  roleName: string
  /** The shift's own label, empty when it only repeats the poste. */
  label: string
  startTime: string
  endTime: string
  /** One cell per day of the week's `days`; null when this row has no shift that day. */
  cells: (WeekCell<S> | null)[]
}

export type WeekGroup<S extends WeekGridShift = WeekGridShift> = { roleName: string; rows: WeekRow<S>[] }

export type Week<S extends WeekGridShift = WeekGridShift> = {
  /** Monday, "YYYY-MM-DD". */
  start: string
  /** Sunday, "YYYY-MM-DD": the title still names the whole calendar week. */
  end: string
  /** The week's days that have at least one shift, Monday first: a day with nothing planned has no column (owner's choice). */
  days: string[]
  groups: WeekGroup<S>[]
  /** Every shift of the week, for the section's figures. */
  shifts: S[]
}

const DAY_MS = 86_400_000

function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
}

/** The Monday of the calendar week holding `iso` (dates are calendar days, read in UTC). */
export function weekStartOf(iso: string): string {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay() // 0 = Sunday
  return addDays(iso, -((weekday + 6) % 7))
}

/** « Anna M. »: the first name and the initial of the last name, as the owner chose for the grid. */
export function weekName(v: WeekGridVolunteer): string {
  const first = normalizeName(v.firstName)
  const initial = normalizeName(v.lastName).charAt(0).toUpperCase()
  return [first, initial ? `${initial}.` : ""].filter(Boolean).join(" ")
}

const ownLabel = (s: WeekGridShift) => {
  const label = normalizeName(s.label)
  return label && label !== normalizeName(s.roleName) ? label : ""
}

/** Postes in the order of the other sheets: lowest display order first, then first appearance. */
function roleOrder(shifts: WeekGridShift[]): string[] {
  const first = new Map<string, number>()
  const order = new Map<string, number>()
  shifts.forEach((s, i) => {
    if (!first.has(s.roleName)) first.set(s.roleName, i)
    order.set(s.roleName, Math.min(order.get(s.roleName) ?? Infinity, s.displayOrder ?? 0))
  })
  return [...first.keys()].sort((a, b) => (order.get(a)! - order.get(b)!) || first.get(a)! - first.get(b)!)
}

const byDateTime = (a: WeekGridShift, b: WeekGridShift) =>
  a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.roleName.localeCompare(b.roleName, "fr")

function cellOf<S extends WeekGridShift>(shifts: S[]): WeekCell<S> {
  const people = shifts.flatMap((s) => s.registrations)
  const names = people
    .map((v) => ({ name: weekName(v), sort: `${normalizeName(v.firstName)} ${normalizeName(v.lastName)}` }))
    .sort((a, b) => a.sort.localeCompare(b.sort, "fr"))
    .map((p) => p.name)
  const capacity = shifts.reduce((n, s) => n + s.capacity, 0)
  // Check each shift separately. A full cell has no count to frame, even if one overbooked shift offsets another below its minimum.
  const belowMinimum = people.length < capacity ? shifts.reduce((highest, s) => {
    const minimum = effectiveMinimum(s)
    return minimum !== null && s.registrations.length < minimum ? Math.max(highest, minimum) : highest
  }, 0) : 0
  return { shifts, names, registered: people.length, capacity, belowMinimum: belowMinimum || null }
}

/**
 * The weeks of an event, in order, each with only the weeks' own shifts. A row is one poste, one
 * own label and one time range; rows sort by start then end time. Two shifts with the same poste,
 * label, times and day share their cell (their names and places add up).
 */
export function buildWeeks<S extends WeekGridShift>(shifts: S[]): Week<S>[] {
  const sorted = [...shifts].sort(byDateTime)
  const roles = roleOrder(sorted)
  const byWeek = new Map<string, S[]>()
  for (const s of sorted) {
    const start = weekStartOf(s.date)
    byWeek.set(start, [...(byWeek.get(start) ?? []), s])
  }
  return [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([start, weekShifts]) =>
    gridOf(weekShifts, roles, start, addDays(start, 6)))
}

/**
 * The whole event as one grid (the print option « Tous les jours sur une page »): the same rows and
 * cells as a week, with a column for every day that has a shift, across the calendar weeks. `start`
 * and `end` are the first and last of those days. Empty when there is no shift.
 */
export function buildSingleGrid<S extends WeekGridShift>(shifts: S[]): Week<S>[] {
  if (shifts.length === 0) return []
  const sorted = [...shifts].sort(byDateTime)
  return [gridOf(sorted, roleOrder(sorted), sorted[0].date, sorted[sorted.length - 1].date)]
}

/** One grid from the shifts of a period: its days, then per poste its rows and their cells. */
function gridOf<S extends WeekGridShift>(weekShifts: S[], roles: string[], start: string, end: string): Week<S> {
  const days = [...new Set(weekShifts.map((s) => s.date))].sort(compareCodeUnits)
  const groups = roles
    .filter((role) => weekShifts.some((s) => s.roleName === role))
    .map((role) => {
      const rows = new Map<string, { label: string; startTime: string; endTime: string; perDay: Map<string, S[]> }>()
      for (const s of weekShifts.filter((x) => x.roleName === role)) {
        const label = ownLabel(s)
        const key = `${s.startTime}|${s.endTime}|${label}`
        const row = rows.get(key) ?? { label, startTime: s.startTime, endTime: s.endTime, perDay: new Map<string, S[]>() }
        row.perDay.set(s.date, [...(row.perDay.get(s.date) ?? []), s])
        rows.set(key, row)
      }
      const ordered = [...rows.values()].sort((a, b) =>
        a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime) || a.label.localeCompare(b.label, "fr"))
      return {
        roleName: role,
        rows: ordered.map((r) => ({
          roleName: role, label: r.label, startTime: r.startTime, endTime: r.endTime,
          cells: days.map((d) => (r.perDay.has(d) ? cellOf(r.perDay.get(d)!) : null)),
        })),
      }
    })
  return { start, end, days, groups, shifts: weekShifts }
}

/** The row's time range, unless its label already says it (« Matin 09:00 - 12:00 »). */
export function rowTimeShown(row: Pick<WeekRow, "label" | "startTime" | "endTime">): boolean {
  if (!row.label) return true
  // « 09:00 », or « 9:00 » without its leading zero.
  // Not preceded by a digit, so « 9:00 » is not found inside « 19:00 ».
  const short = row.startTime.replace(/^0(\d)/, "$1")
  return ![row.startTime, short].some((t) => new RegExp(`(^|\\D)${t}`).test(row.label))
}

/** « Matin 09:00–12:00 », « 09:00–12:00 », or the label alone when it already holds the time. */
export function rowTitle(row: Pick<WeekRow, "label" | "startTime" | "endTime">): string {
  const range = `${row.startTime}–${row.endTime}`
  if (!row.label) return range
  return rowTimeShown(row) ? `${row.label} ${range}` : row.label
}

/** The same shortage in the CSV and in the sheet's spoken count. */
export function weekCellMinimumText(cell: WeekCell, spoken = false): string {
  if (cell.belowMinimum === null) return ""
  const key = cell.shifts.length > 1 ? "sharedBelow" : "below"
  return say(spoken ? `spoken.${key}` : key, { min: cell.belowMinimum })
}

/** The names, fill and minimum status for one CSV cell, or "" without a shift. */
export function cellText(cell: WeekCell | null): string {
  if (!cell) return ""
  const names = cell.names.length ? cell.names.join(", ") : say("nobody")
  const minimum = weekCellMinimumText(cell)
  return `${names} (${cell.registered}/${cell.capacity})${minimum ? ` · ${minimum}` : ""}`
}

const csvDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const
const dayName = (iso: string) => say(`days.${DAY_KEYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]}`)

/**
 * The same grid for a spreadsheet: per week, a title line, a header (« Poste », « Horaire », then
 * the week's days that have a shift, with their date), one line per row, and an empty line before the next week. The
 * shared serializer adds the BOM and semicolons Excel expects and neutralises formulas.
 */
export function weeklyCsv(weeks: Week[], kind: EventKind): string {
  const lines: string[][] = []
  weeks.forEach((w, i) => {
    if (i > 0) lines.push([])
    lines.push([say("week", { start: csvDate(w.start), end: csvDate(w.end) })])
    lines.push([weekGridTexts(kind)("poste"), say("time"), ...w.days.map((d) => `${dayName(d)} ${csvDate(d)}`)])
    for (const g of w.groups) for (const r of g.rows) lines.push([g.roleName, rowTitle(r), ...r.cells.map(cellText)])
  })
  const [first, ...rest] = lines.length ? lines : [[say("noShifts")]]
  return csvDocument(first, rest)
}

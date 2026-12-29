// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { addDays } from "@/lib/registration-window"

/**
 * A long absence (#1923): « Je serai absent du … au … », calendar days of the organisation's time
 * zone, both included. Pure rules shared by the personal page, the organisation's side and the
 * server; no Prisma here (this module runs in client bundles too).
 */

/** The longest absence, in days: long enough for a long illness or a season abroad, short enough to catch a wrong year. */
export const ABSENCE_MAX_DAYS = 366

export type AbsenceRange = { fromDay: string; untilDay: string }

/** An absence as the pages show it; `createdByType` is "volunteer" or "admin". */
export type AbsenceView = AbsenceRange & { id: string; createdByType: string }

export type AbsenceRangeError = "invalid" | "past" | "order" | "too_long"

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** A real calendar day "YYYY-MM-DD" (2027-02-30 is not one). */
export function isDayKey(raw: unknown): raw is string {
  if (typeof raw !== "string" || !DAY.test(raw)) return false
  const d = new Date(`${raw}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw
}

/** Today as "YYYY-MM-DD" in the organisation's zone. */
export function todayInZone(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}

/** Whole days from `from` to `until`, both included. */
export function absenceLengthDays(range: AbsenceRange): number {
  return Math.round((Date.parse(`${range.untilDay}T00:00:00Z`) - Date.parse(`${range.fromDay}T00:00:00Z`)) / 86_400_000) + 1
}

/**
 * Checks a range given by a person or an organiser. Starts today at the earliest (a past day has
 * nothing left to cancel), ends on or after its start, lasts at most ABSENCE_MAX_DAYS.
 */
export function checkAbsenceRange(raw: { fromDay?: unknown; untilDay?: unknown }, today: string): AbsenceRange | AbsenceRangeError {
  if (!isDayKey(raw.fromDay) || !isDayKey(raw.untilDay)) return "invalid"
  const range = { fromDay: raw.fromDay, untilDay: raw.untilDay }
  if (range.fromDay < today) return "past"
  if (range.untilDay < range.fromDay) return "order"
  if (absenceLengthDays(range) > ABSENCE_MAX_DAYS) return "too_long"
  return range
}

/** Whether two ranges share at least one day. */
export function absencesOverlap(a: AbsenceRange, b: AbsenceRange): boolean {
  return a.fromDay <= b.untilDay && b.fromDay <= a.untilDay
}

/** Whether `day` falls in one of the ranges. */
export function dayInAbsences(day: string, ranges: readonly AbsenceRange[]): boolean {
  return ranges.some((r) => r.fromDay <= day && day <= r.untilDay)
}

/** A stored day (a date at UTC midnight, like Shift.date) as "YYYY-MM-DD". */
export function absenceDayKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** "YYYY-MM-DD" as the stored date at UTC midnight. */
export function absenceDayDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`)
}

/** The last day an absence may end on, from its start. */
export function absenceLastDay(fromDay: string): string {
  return addDays(fromDay, ABSENCE_MAX_DAYS - 1)
}

/** Both days complete (a date field is empty while it is typed) and in order. */
export function isAbsenceRangeInOrder(range: AbsenceRange): boolean {
  return isDayKey(range.fromDay) && isDayKey(range.untilDay) && range.fromDay <= range.untilDay
}

export const ABSENCE_RANGE_ERRORS: Record<AbsenceRangeError | "overlap", string> = {
  invalid: "Indique une date de début et une date de fin.",
  past: "La date de début ne peut pas être passée.",
  order: "La date de fin doit être le même jour que la date de début ou après.",
  too_long: "Une absence dure au plus un an.",
  overlap: "Une absence couvre déjà une partie de ces dates : modifie-la plutôt.",
}

/** The same refusals for an organiser, who is addressed formally (the admin pages). */
export const ADMIN_ABSENCE_RANGE_ERRORS: Record<AbsenceRangeError | "overlap", string> = {
  invalid: "Indiquez une date de début et une date de fin.",
  past: "La date de début ne peut pas être passée.",
  order: "La date de fin doit être le même jour que la date de début ou après.",
  too_long: "Une absence dure au plus un an.",
  overlap: "Une absence de ce membre couvre déjà une partie de ces dates : modifiez-la plutôt.",
}

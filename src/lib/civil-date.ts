// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Calendar dates ("YYYY-MM-DD") as the API accepts them. The forms send this format; the API is
 * the authority, so anything else (a typo, "2026-02-30", a free string) is refused with a 400
 * instead of becoming an Invalid Date that throws on save or, worse, slips through a comparison
 * (an Invalid Date birth date made every minimum-age check pass).
 */

/** A real calendar day written YYYY-MM-DD (no 30 February, no 2026-13-01). */
export function isCivilDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/** Today in UTC as YYYY-MM-DD (dates are stored as UTC midnight). */
const todayIso = (now: Date) => now.toISOString().slice(0, 10)

/** A birth date: a real day, not in the future, not before 1900. */
export function isPlausibleBirthDate(s: string, now: Date = new Date()): boolean {
  return isCivilDate(s) && s >= "1900-01-01" && s <= todayIso(now)
}

/** Whether a day (YYYY-MM-DD) falls within an event's stored period; true when the period is unknown. */
export function isDayInPeriod(day: string, start?: Date | null, end?: Date | null): boolean {
  if (!start || !end) return true
  return day >= start.toISOString().slice(0, 10) && day <= end.toISOString().slice(0, 10)
}

/** A period is in order when it ends on or after its start (civil dates compare as strings). */
export function isOrderedPeriod(start: string, end: string): boolean {
  return end >= start
}

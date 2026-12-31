// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { customAlphabet } from "nanoid"
import { toMin, toMinEnd } from "./gantt-utils"

const nanoid = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 24)

export function generateToken(): string {
  return nanoid()
}

/**
 * A calendar day (stored at midnight UTC, or written YYYY-MM-DD) as « samedi 1er juin », read in UTC:
 * the same text on the server and in any browser, so the server-rendered public event page and its
 * hydration agree (#773), and the same day in an email whatever the zone of the server (#1581).
 */
export function formatCalendarDay(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date
  return dateText(d, "fr", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
}



/** The same calendar day as « 14/06/2026 », read in UTC like formatCalendarDay (#1595). */
export function formatNumericCalendarDay(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date
  return dateText(d, "fr", { timeZone: "UTC" })
}

/** « Le créneau « Bar » est ouvert à partir de 18 ans. »: shown when the person is too young for these shifts. */
export function minimumAgeText(shifts: { label: string; minAge: number | null }[]): string {
  if (shifts.length === 1) return `Le créneau « ${shifts[0].label} » est ouvert à partir de ${shifts[0].minAge} ans.`
  return `Ces créneaux ont un âge minimum : ${shifts.map((s) => `${s.label} (${s.minAge} ans)`).join(", ")}.`
}

/** The same calendar day as « 1er juin 2026 », read in UTC too (#1581): an event's start and end days. */
export function formatShortDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date
  return dateText(d, "fr", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })
}

// Age in whole years on `referenceDate` — the shift's date for the minimum-age rule (#192): what
// matters is being old enough on the day of the shift, not on the day of registration. Shared by
// the public form's client-side check and the server-side enforcement it mirrors, so the two
// never drift apart. UTC getters: a "YYYY-MM-DD" birth date and Shift.date are both stored as
// UTC midnight, local getters would shift them by a day west of UTC.
export function calculateAgeAt(birthDate: Date | string, referenceDate: Date | string): number {
  const birth = typeof birthDate === "string" ? new Date(birthDate) : birthDate
  const ref = typeof referenceDate === "string" ? new Date(referenceDate) : referenceDate
  let age = ref.getUTCFullYear() - birth.getUTCFullYear()
  const monthDiff = ref.getUTCMonth() - birth.getUTCMonth()
  if (monthDiff < 0 || (monthDiff === 0 && ref.getUTCDate() < birth.getUTCDate())) age--
  return age
}

// Shifts (among `shifts`) whose minimum age the volunteer doesn't reach on the shift's own date.
export function shiftsTooYoungFor<T extends { minAge: number | null; date: Date | string }>(
  birthDate: Date | string,
  shifts: T[],
): T[] {
  // Fails closed: an age that can't be computed (NaN) never reaches the minimum.
  return shifts.filter((s) => s.minAge != null && !(calculateAgeAt(birthDate, s.date) >= s.minAge))
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

export function shiftsOverlap(
  a: { startTime: string; endTime: string; date: Date | string },
  b: { startTime: string; endTime: string; date: Date | string }
): boolean {
  // Compare absolute intervals: a shift that runs past midnight (22:00 to 02:00) also
  // overlaps shifts of the next calendar day, and legacy hours above 23 still work.
  const interval = (s: { startTime: string; endTime: string; date: Date | string }) => {
    const day = new Date(new Date(s.date).toISOString().split("T")[0]).getTime() / 60000
    return { start: day + toMin(s.startTime), end: day + toMinEnd(s.endTime, s.startTime) }
  }
  const ia = interval(a)
  const ib = interval(b)
  return ia.start < ib.end && ib.start < ia.end
}

export function cn(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(" ")
}

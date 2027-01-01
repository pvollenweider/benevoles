// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale, insideSentence } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { crossesMidnight, toMin } from "./gantt-utils"
import { fmtHour, fmtShortDate } from "./registrations-list"

/**
 * A shift's name and time in words, for accessible names and texts a screen reader reads (#582):
 * commas instead of the « · » read « point », « de 10h à 12h » instead of the en dash read
 * « tiret ». Pure, so it can be shared by client components and tested on its own.
 */

/** "Samedi 4 juillet" from an ISO date (read in UTC, so server and browser agree). */
export function dayLabel(date: string): string {
  const day = dateText(new Date(`${date}T00:00:00Z`), currentLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}`
}

/**
 * « Samedi 4 juillet » in the current year, « Samedi 4 juillet 2027 » when the year differs: a
 * date without its year becomes wrong once the page spans a new year (a shift booked in January
 * for the following summer, for instance). `now` is explicit so the rule is testable and stable.
 */
export function dayLabelWithYear(date: string, now: Date = new Date()): string {
  const label = dayLabel(date)
  const year = Number(date.slice(0, 4))
  return year === now.getFullYear() ? label : `${label} ${year}`
}

type ShiftNameParts = { roleName: string; label?: string | null }
type ShiftWhenParts = { date: string; startTime: string; endTime: string }

/** The sentences about hours of messages/fr/shared/common.json: the view `common`, or `timesTexts` on the server. */
export type TimeTexts = (key: "timeRange" | "timeRangeNextDay", values: { start: string; end: string }) => string

/**
 * « de 10h à 12h », « de 22h à 2h, jusqu'au lendemain » (fmtHour, modulo 24). A legacy end written
 * past 24:00 (« 25:30 ») also runs into the next day.
 */
export function spokenTimeRange(t: TimeTexts, start: string, end: string): string {
  const nextDay = crossesMidnight(start, end) || toMin(end) > 24 * 60
  return t(nextDay ? "timeRangeNextDay" : "timeRange", { start: fmtHour(start), end: fmtHour(end) })
}

/** « Bar, Soir », or « Bar » when the label is the role (or empty). */
export function spokenShiftName(s: ShiftNameParts): string {
  return s.label && s.label !== s.roleName ? `${s.roleName}, ${s.label}` : s.roleName
}

/** « sam. 4 juil., de 10h à 12h »: the short date of a table cell, in words. */
export function spokenShortWhen(t: TimeTexts, s: ShiftWhenParts): string {
  return `${fmtShortDate(s.date)}, ${spokenTimeRange(t, s.startTime, s.endTime)}`
}

/** « Bar, Soir, samedi 4 juillet, de 10h à 12h ». */
export function spokenShift(t: TimeTexts, s: ShiftNameParts & ShiftWhenParts): string {
  const day = dayLabel(s.date)
  return `${spokenShiftName(s)}, ${insideSentence(day)}, ${spokenTimeRange(t, s.startTime, s.endTime)}`
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { crossesMidnight, toMin } from "@/lib/gantt-utils"
import { fmtHour } from "@/lib/registrations-list"
import { dayLabel, dayLabelWithYear } from "@/lib/spoken-time"

/**
 * Dates and times as values for a catalogue sentence: the words around them (« de … à … ») belong
 * to the catalogue. French formats only so far; a second language takes its own here (#648).
 */

/** The hours of « de 10h à 12h », and whether the shift runs into the next day. */
export function shiftHours(start: string, end: string): { start: string; end: string; nextDay: boolean } {
  return { start: fmtHour(start), end: fmtHour(end), nextDay: crossesMidnight(start, end) || toMin(end) > 24 * 60 }
}

/** « samedi 4 juillet » and « 12:30 », in the organisation's time zone. */
export function instantParts(at: Date, timeZone: string): { day: string; time: string } {
  return {
    day: dateText(at, "fr", { timeZone, weekday: "long", day: "numeric", month: "long" }),
    time: dateText(at, "fr", { timeZone, hour: "2-digit", minute: "2-digit" }),
  }
}

/** « samedi 4 juillet », for a civil date (YYYY-MM-DD) inside a sentence. */
export function dayInSentence(date: string): string {
  const label = dayLabel(date)
  return label.charAt(0).toLowerCase() + label.slice(1)
}

/** The same with the year when it is not the current one, for the day of a shift as the API sends it (midnight UTC). */
export function shiftDayInSentence(date: string): string {
  const label = dayLabelWithYear(date.slice(0, 10))
  return label.charAt(0).toLowerCase() + label.slice(1)
}

/** « mercredi 1er juillet » and « 23h59 », for a deadline in the event's time zone. */
export function deadlineParts(at: Date, timeZone: string): { day: string; time: string } {
  return { day: instantParts(at, timeZone).day, time: fmtHour(at.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })) }
}

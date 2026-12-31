// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { shiftProblem, type ShiftProblem } from "./shift-problems"
import { fromMin, toMin, toMinEnd } from "./gantt-utils"
import { fmtDuration } from "./signup-recap"

/**
 * A series of shifts in one go (#393): « Buvette, samedi de 10 h à 22 h, créneaux de deux heures »
 * gives six shifts, each editable afterwards. Pure: the form previews the same list the API
 * creates.
 */

export const SERIES_MAX_SHIFTS = 48
export const SERIES_MIN_SLOT_MINUTES = 15
export const SERIES_MAX_BREAK_MINUTES = 240

export type SeriesInput = {
  /** First day of the series, "YYYY-MM-DD". */
  date: string
  /** Wall-clock "HH:MM"; an end at or before the start means the next morning. */
  startTime: string
  endTime: string
  slotMinutes: number
  /** Gap between two shifts, in minutes (0 by default). */
  breakMinutes?: number
}

export type SeriesSlot = { date: string; startTime: string; endTime: string; minutes: number }

/** `days` after a "YYYY-MM-DD" date, in UTC (shift dates are UTC midnights). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * The shifts of a series, in order. The last one is shorter when the range doesn't divide
 * evenly, so the whole range is covered; the caller may drop it. A shift that starts after
 * midnight belongs to the next calendar date, as elsewhere in the app.
 */
export function generateShiftSeries({ date, startTime, endTime, slotMinutes, breakMinutes = 0 }: SeriesInput): SeriesSlot[] {
  const start = toMin(startTime)
  const end = toMinEnd(endTime, startTime)
  const slots: SeriesSlot[] = []
  for (let from = start; from < end && slots.length < SERIES_MAX_SHIFTS; from += slotMinutes + breakMinutes) {
    const to = Math.min(from + slotMinutes, end)
    slots.push({
      date: addDays(date, Math.floor(from / 1440)),
      startTime: fromMin(from),
      endTime: fromMin(to),
      minutes: to - from,
    })
  }
  return slots
}

/** Why the series can't be generated, or null. Mirrors the API's validation for the form. */
export function seriesProblem(input: SeriesInput): ShiftProblem | null {
  if (!Number.isInteger(input.slotMinutes) || input.slotMinutes < SERIES_MIN_SLOT_MINUTES)
    return shiftProblem("slotMin", { min: SERIES_MIN_SLOT_MINUTES })
  const brk = input.breakMinutes ?? 0
  if (!Number.isInteger(brk) || brk < 0 || brk > SERIES_MAX_BREAK_MINUTES)
    return shiftProblem("breakRange", { max: SERIES_MAX_BREAK_MINUTES })
  if (input.startTime === input.endTime) return shiftProblem("sameTimes")
  const total = toMinEnd(input.endTime, input.startTime) - toMin(input.startTime)
  if (input.slotMinutes > total) return shiftProblem("slotTooLong")
  if (Math.ceil(total / (input.slotMinutes + brk)) > SERIES_MAX_SHIFTS)
    return shiftProblem("seriesMax", { max: SERIES_MAX_SHIFTS })
  return null
}

/** « 6 créneaux de 2 h, le dernier de 1 h 30 » for the preview and the confirmation. */
export function describeSeries(t: ReturnType<typeof useTranslations<"shiftSeries">>, slots: SeriesSlot[]): string {
  if (slots.length === 0) return t("slots.none")
  const full = slots[0].minutes
  const last = slots[slots.length - 1].minutes
  return t(last === full ? "slots.same" : "slots.lastShorter", { count: slots.length, duration: fmtDuration(full), last: fmtDuration(last) })
}


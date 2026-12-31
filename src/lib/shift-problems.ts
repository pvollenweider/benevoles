// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Why a shift, a series or a repeated shift can't be saved: a code and its values. The screen writes
 * the sentence in its language (shift-problem-text.ts), the server in French (shift-problem-answer.ts).
 */
export type ShiftProblemCode =
  | "capacityWhole"
  | "capacityMin"
  | "capacityMax"
  | "minimumWhole"
  | "minimumMin"
  | "minimumMax"
  | "minimumOverPlaces"
  | "minimumOnShifts"
  | "timeFormat"
  | "sameTimes"
  | "slotMin"
  | "breakRange"
  | "slotTooLong"
  | "seriesMax"
  | "periodNeeded"
  | "periodOrder"
  | "outsideEvent"
  | "periodMax"
  | "weekdayNeeded"
  | "monthWeek"
  | "closure"
  | "noDate"
  | "repeatMax"
  | "nothingToChange"
  | "noDateLeft"
  | "severalSlots"
  | "moreRegistered"
  | "minimumOnDates"

export type ShiftProblem = { code: ShiftProblemCode; values?: Record<string, number> }

export const shiftProblem = (code: ShiftProblemCode, values?: Record<string, number>): ShiftProblem => (values ? { code, values } : { code })

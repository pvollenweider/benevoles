// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** Calendar dates as the API reads them, and what it answers when they are refused. On the server only: civil-date.ts holds the rules. */
import { serverTexts } from "@/i18n/answers"
import { z } from "zod"
import { isCivilDate, isPlausibleBirthDate } from "./civil-date"
import { compareCodeUnits } from "./sort-order"

const planning = serverTexts("planningAnswers")
const common = serverTexts("commonAnswers")

export const civilDateSchema = z.string().trim().refine(isCivilDate, { error: () => common("date.invalid") })

export const birthDateSchema = z.string().trim().refine((s) => isPlausibleBirthDate(s), { error: () => common("date.birth") })

/**
 * The refusal of new event dates that would leave live shifts outside the period (#1786), or null.
 * Every shift falls within its event (`shift.outsideEvent`); shortening the period must not
 * break that silently, so the organiser moves or cancels those shifts first.
 */
export function shiftsOutsidePeriodError(shiftDays: string[], start: string, end: string): string | null {
  const outside = [...new Set(shiftDays.filter((d) => d < start || d > end))].sort(compareCodeUnits)
  if (outside.length === 0) return null
  const days = outside.map((d) => d.split("-").reverse().join(".")).join(", ")
  return planning("shift.outsidePeriod", { days })
}

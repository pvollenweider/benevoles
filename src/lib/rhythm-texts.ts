// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Messages } from "@/i18n/messages"
import type { SeriesPattern } from "./registration-series-copy"

type Say = (key: keyof Messages["rhythm"], values: Record<string, string>) => string

/** Says a rhythm in the reader's language. */
export type Rhythm = (pattern: SeriesPattern) => string

/**
 * « chaque mardi », « un mardi sur deux », « le 1er et le 3e samedi du mois », from
 * messages/fr/shared/rhythm.json (#648). The organiser's screens still read `describeWeekdays`: a test
 * keeps the words the same. The last position of the month (-1) comes last.
 */
export const rhythmIn = (say: Say, locale: string): Rhythm => ({ weekdays, everyWeeks, monthWeeks }) => {
  if (weekdays.length === 0) return ""
  const list = (items: string[]) => new Intl.ListFormat(locale, { type: "conjunction" }).format(items)
  const ordered = (numbers: readonly number[]) => [...new Set(numbers)].sort((a, b) => (a < 0 ? 99 : a) - (b < 0 ? 99 : b)).map(String)
  const days = list(ordered(weekdays).map((day) => say("day", { day })))
  if (monthWeeks.length > 0) return say("monthly", { positions: list(ordered(monthWeeks).map((position) => say("position", { position }))), days })
  return say(everyWeeks === 2 ? "everyOther" : "every", { days })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { formatDay, openHorizonDay, OPEN_WEEKS_MAX, OPEN_WEEKS_MIN } from "./registration-window"

/**
 * « Ouvrir les créneaux au fil des semaines » in the event form (#1922): the box, the number of
 * weeks as typed, what gets saved and what the form says. Pure, client-safe.
 */

export type OpenWeeksForm = { on: boolean; weeks: string }

/** The weeks the form proposes when the box is first ticked: a month and a half ahead. */
export const OPEN_WEEKS_DEFAULT = 6

export function openWeeksFormFrom(openWeeksAhead: number | null | undefined): OpenWeeksForm {
  return openWeeksAhead == null ? { on: false, weeks: String(OPEN_WEEKS_DEFAULT) } : { on: true, weeks: String(openWeeksAhead) }
}

const WHOLE = /^\d{1,2}$/

/** What to save: a number of weeks, null (box off), or undefined while the typed value is wrong. */
export function openWeeksPayload(f: OpenWeeksForm): number | null | undefined {
  if (!f.on) return null
  const raw = f.weeks.trim()
  if (!WHOLE.test(raw)) return undefined
  const n = Number(raw)
  return n >= OPEN_WEEKS_MIN && n <= OPEN_WEEKS_MAX ? n : undefined
}

export const OPEN_WEEKS_ERROR = `Entre ${OPEN_WEEKS_MIN} et ${OPEN_WEEKS_MAX} semaines entières.`

export function openWeeksError(f: OpenWeeksForm): string | null {
  return f.on && openWeeksPayload(f) === undefined ? OPEN_WEEKS_ERROR : null
}

/** « Aujourd'hui, les créneaux jusqu'au lundi 13 avril sont ouverts. », or null while invalid. */
export function openWeeksHint(f: OpenWeeksForm, now: Date, timeZone: string): string | null {
  const weeks = openWeeksPayload(f)
  if (weeks == null) return null
  return `Aujourd'hui, les créneaux jusqu'au ${formatDay(openHorizonDay(now, weeks, timeZone)!)} sont ouverts aux inscriptions.`
}

/** The public page's line when shifts are held back: how far ahead, and from which date. */
export function rollingWindowLine(w: { weeks: number; hiddenFrom: string | null } | null | undefined): string | null {
  if (!w?.hiddenFrom) return null
  return `Les créneaux ouvrent ${w.weeks} semaine${w.weeks > 1 ? "s" : ""} à l'avance : les suivants, à partir du ${formatDay(w.hiddenFrom)}, s'ouvriront au fil des jours.`
}

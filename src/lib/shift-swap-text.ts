// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { insideSentence } from "@/i18n/current"
import { dayLabel, spokenTimeRange, type TimeTexts } from "./spoken-time"
import type { SwapShiftView } from "./shift-swap-view"

/**
 * How a shift is written in a swap (#1174), on the volunteer's personal page and the organisers'
 * screens, and the words of the organisers' option (« vous »). The volunteers' texts are in
 * messages/fr/personal/shift-swaps.json. Pure: client components import it.
 */

export const SWAPS_SECTION_ID = "echanges"

/** « samedi 4 juillet, de 10h à 12h »: a shift's day and hours, in words. */
export function swapWhen(t: TimeTexts, s: Pick<SwapShiftView, "date" | "startTime" | "endTime">): string {
  const day = dayLabel(s.date)
  return `${insideSentence(day)}, ${spokenTimeRange(t, s.startTime, s.endTime)}`
}

/** « Bar, Soir » or « Bar »: the poste and the shift's own label when it differs. */
export function swapMission(s: Pick<SwapShiftView, "roleName" | "label">): string {
  return s.label && s.label !== s.roleName ? `${s.roleName}, ${s.label}` : s.roleName
}

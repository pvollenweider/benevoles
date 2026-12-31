// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { effectiveMinimum, type StaffingState, type StaffingSummary } from "./staffing"

/** How a shift stands against its places (view `staffingState`). */
export type StaffingStateTexts = ReturnType<typeof useTranslations<"staffingState">>
type StaffingTexts = ReturnType<typeof useTranslations<"staffing">>
type Counted = { capacity: number; minVolunteers?: number | null }

/**
 * The state in words, next to the figures (« 2/4 · minimum atteint »): never told by colour
 * alone. Null without a minimum, so such a shift reads as before.
 */
export function staffingStateText(t: StaffingStateTexts, s: Counted, state: StaffingState): string | null {
  const min = effectiveMinimum(s)
  if (min == null) return null
  if (state === "below_minimum") return t("below", { min })
  if (state === "minimum_reached") return t("reached")
  if (state === "full") return t("full")
  return null
}

/** The same for a screen reader, where « (2) » would be read as a bare number: « sous le minimum de 2 ». */
export function spokenStaffingState(t: StaffingStateTexts, s: Counted, state: StaffingState): string | null {
  const min = effectiveMinimum(s)
  if (min != null && state === "below_minimum") return t("spokenBelow", { min })
  return staffingStateText(t, s, state)
}

/** « 2 inscrits sur 3 places »: the spoken form of « 2/3 » on the printed sheets and the export. */
export const placesInWords = (t: StaffingStateTexts, registered: number, capacity: number): string => t("places", { count: registered, capacity })

/** « 3 inscrits sur 5 »: a shift's places in words, for « 3/5 » read « 3 barre 5 » (#587). */
export const spokenPlaces = (t: StaffingStateTexts, registered: number, capacity: number): string => t("registered", { count: registered, capacity })

/** One sentence for the event page: « Il manque encore 12 personnes sur 30 places (7 créneaux). » */
export function staffingHeadline(t: StaffingTexts, totals: StaffingSummary["totals"]): string {
  if (totals.shifts === 0) return t("headline.none")
  if (totals.missing === 0) return t("headline.complete")
  return t("headline.missing", { count: totals.missing, capacity: totals.capacity, shifts: totals.shifts })
}

/** « 2 créneaux sont sous leur minimum. » after the headline (#949); null when none is. */
export const belowMinimumSentence = (t: StaffingTexts, count: number): string | null => (count > 0 ? t("headline.belowMinimum", { count }) : null)

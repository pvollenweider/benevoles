// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { fmt } from "./gantt-utils"
import { spokenTimeRange, type TimeTexts } from "./spoken-time"
import { shiftStaffingState } from "./staffing"
import { spokenPlaces, spokenStaffingState, staffingStateText, type StaffingStateTexts } from "./staffing-text"

/** What a shift's bar says on the admin timeline (views `shiftTimeline` and `staffingState`). */
type Texts = ReturnType<typeof useTranslations<"shiftTimeline">>
type BarShift = { roleName: string; label?: string | null; startTime: string; endTime: string; registrationCount: number; capacity: number; minAge?: number | null; minVolunteers?: number | null }

const stateOf = (s: Pick<BarShift, "registrationCount" | "capacity" | "minVolunteers">) => shiftStaffingState({ ...s, active: s.registrationCount })

/** The hours a bar on the admin timeline shows: « 07h–09h ». */
export function timelineBarTime(s: { startTime: string; endTime: string }): string {
  return `${fmt(s.startTime)}–${fmt(s.endTime)}`
}

/**
 * The accessible name of a shift's bar on the admin timeline: the role (shown by the row, not the
 * bar), then the bar's visible text in its order, then the action. A narrow bar (#1470,
 * NARROW_BAR_PX) shows its label before its hours, and its name follows (`labelFirst`): « Bar, 10h30–12h15, Soir,
 * 3/5 inscrits, 2 libres, modifier ». It holds the visible words in a row so that a voice command
 * using them reaches the bar (WCAG 2.5.3, axe `label-content-name-mismatch`); the « · » of the bar
 * becomes a comma. The hours and places in words (#587) are its description, `timelineBarDescription`.
 */
export function timelineBarName(t: Texts, tState: StaffingStateTexts, s: BarShift, opts: { labelFirst?: boolean } = {}): string {
  const hasLabel = !!s.label && s.label !== s.roleName
  const parts = [timelineBarTime(s), ...(hasLabel ? [s.label] : [])]
  return [s.roleName, ...(opts.labelFirst ? parts.reverse() : parts), ...barPlaces(t, tState, s), t("bar.edit")].join(", ")
}

/**
 * The description of a bar on the admin timeline (#587), read after its name: the hours and places
 * in words, for « 07h–09h » and « 3/5 » read with « tiret » and « barre »: « de 10h30 à 12h, 3
 * inscrits sur 5, complet, 18 ans minimum ».
 */
export function timelineBarDescription(t: Texts, tState: StaffingStateTexts, tTime: TimeTexts, s: BarShift, full: boolean): string {
  const free = s.capacity - s.registrationCount
  // Against the minimum (#949): « sous le minimum de 2 », « minimum atteint », as on the bar.
  const state = full ? tState("full") : spokenStaffingState(tState, s, stateOf(s)) ?? (free > 0 ? t("bar.free", { count: free }) : null)
  return [spokenTimeRange(tTime, s.startTime, s.endTime), spokenPlaces(tState, s.registrationCount, s.capacity), state, s.minAge != null ? t("bar.minimumAge", { age: s.minAge }) : null].filter(Boolean).join(", ")
}

/** The parts of the places line, in its order. */
function barPlaces(t: Texts, tState: StaffingStateTexts, s: Pick<BarShift, "registrationCount" | "capacity" | "minAge" | "minVolunteers">): string[] {
  const free = s.capacity - s.registrationCount
  const minState = free > 0 ? staffingStateText(tState, s, stateOf(s)) : null
  return [
    ...(s.minAge != null ? [t("bar.minimumAgeShort", { age: s.minAge })] : []),
    t("bar.registered", { count: s.registrationCount, capacity: s.capacity }),
    minState ?? (free > 0 ? t("bar.free", { count: free }) : t("bar.full")),
  ]
}

/**
 * The places line of a bar on the admin timeline (#925): « 2/4 inscrits · 2 libres », « 3/3 inscrits
 * · Complet », after « 18 ans min. · » for a shift with a minimum age (first, so that a narrow bar
 * cuts the figures rather than the rule). « inscrits » says what the figures count, « libres »
 * agrees with the number as in the list view. With a minimum of people (#949), the state takes the
 * place of the free spots: « 1/4 inscrits · sous le minimum (2) », « 2/4 inscrits · minimum atteint ».
 */
export const timelineBarPlaces = (t: Texts, tState: StaffingStateTexts, s: Pick<BarShift, "registrationCount" | "capacity" | "minAge" | "minVolunteers">): string => barPlaces(t, tState, s).join(" · ")

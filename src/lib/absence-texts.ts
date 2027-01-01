// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { absenceLengthDays, isAbsenceRangeInOrder, type AbsenceRange } from "./volunteer-absence"
import { ABSENCE_LONG_DAYS, absenceDay, absenceStarted } from "./volunteer-absence-copy"

/**
 * Which sentence of messages/fr/personal/absence.json the « Tes absences » section says (#648). The
 * organiser's screen has its own (member-absence-copy.ts).
 */
export type AbsenceTexts = ReturnType<typeof useTranslations<"absence">>

const days = (range: AbsenceRange, today: string) => ({ from: absenceDay(range.fromDay, today), until: absenceDay(range.untilDay, today) })
const length = (range: AbsenceRange) => (range.fromDay === range.untilDay ? "one" : "span")
/** An absence under way is said by its end, one day by its date, the others by both. */
const kind = (range: AbsenceRange, today: string) => (absenceStarted(range, today) ? "ongoing" : length(range))

/** « Du mardi 3 mars au mardi 15 avril », « Le mardi 3 mars », « En cours, jusqu'au mardi 15 avril ». */
export function absenceRangeText(range: AbsenceRange, today: string, t: AbsenceTexts): string {
  return t(`range.${kind(range, today)}`, days(range, today))
}

/** The range a preview is about, named as the new one or the changed one. */
export function absencePreviewText(range: AbsenceRange, today: string, changing: boolean, t: AbsenceTexts): string {
  return t(`preview.${changing ? "changed" : "new"}.${kind(range, today)}`, days(range, today))
}

/**
 * The live summary under the two dates: the length and the range in words, and a warning past two
 * months. Null while the range is not complete and in order.
 */
export function absenceSummaryText(range: AbsenceRange, today: string, t: AbsenceTexts): { text: string; warning: string | null } | null {
  if (!isAbsenceRangeInOrder(range)) return null
  const count = absenceLengthDays(range)
  return { text: t(`form.length.${kind(range, today)}`, { days: count, ...days(range, today) }), warning: count > ABSENCE_LONG_DAYS ? t("form.long") : null }
}

/**
 * The answer once the server recorded the absence: what it really cancelled and kept, which may
 * differ from the preview (a place taken or settled meanwhile). The association is said to be told
 * only when something was cancelled.
 */
export function absenceSavedText(range: AbsenceRange, today: string, done: { cancelled: number; kept: number; changed: boolean; team: string }, t: AbsenceTexts): string {
  const { team } = done
  return [
    t(`saved.${done.changed ? "changed" : "new"}.${length(range)}`, days(range, today)),
    t("saved.cancelled", { count: done.cancelled, team }),
    done.kept > 0 ? t("saved.kept", { count: done.kept, team }) : null,
  ].filter(Boolean).join(" ")
}

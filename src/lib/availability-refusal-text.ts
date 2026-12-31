// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { dayInSentence, shiftHours } from "@/i18n/format"
import type { AvailabilityRefusal } from "./event-availability"

/** The view of the person asked; the organisers' (availabilityAnswers) has the same keys for a refusal. */
export type AvailabilityTexts = ReturnType<typeof useTranslations<"availability">>

/** « de 20h à 3h le lendemain », one range of a date. */
export function hoursText(t: AvailabilityTexts, range: { startTime: string; endTime: string }): string {
  const { start, end, nextDay } = shiftHours(range.startTime, range.endTime)
  return t(nextDay ? "hoursNextDay" : "hours", { start, end })
}

/** Why the dates and hours of a submission are refused, in the reader's words. */
export function checkRefusalText(t: AvailabilityTexts, refusal: AvailabilityRefusal): string {
  switch (refusal.code) {
    case "same_time":
    case "hour_skipped":
    case "hour_repeated":
      return t(`refused.${refusal.code}`, { day: dayInSentence(refusal.details.date), time: refusal.details.time })
    case "outside_event":
      return t("refused.outside_event", { day: dayInSentence(refusal.details.date) })
    case "overlap": {
      const { first, second } = refusal.details
      const hours = { first: hoursText(t, first), second: hoursText(t, second) }
      return first.date === second.date
        ? t("refused.overlap", { day: dayInSentence(first.date), ...hours })
        : t("refused.overlap_night", { firstDay: dayInSentence(first.date), secondDay: dayInSentence(second.date), ...hours })
    }
  }
}

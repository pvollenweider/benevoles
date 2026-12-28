// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { dayInSentence, shiftHours } from "@/i18n/format"
import { frenchLang } from "@/i18n/locales"
import type { SaveRefusal } from "@/lib/event-availability-data"

type T = ReturnType<typeof useTranslations<"availability">>

/** « de 20h à 3h le lendemain », one range of a date. */
export function hoursText(t: T, range: { startTime: string; endTime: string }): string {
  const { start, end, nextDay } = shiftHours(range.startTime, range.endTime)
  return t(nextDay ? "hoursNextDay" : "hours", { start, end })
}

/**
 * Why the server refused a save, in the page's language. A refusal the page does not know keeps the
 * server's sentence, which is in French; a page in another language says the general one instead.
 */
export function refusalText(t: T, locale: string, data: { error?: unknown; code?: unknown }): string {
  const refusal = data as SaveRefusal | { code: "not_found" } | { code?: undefined }
  switch (refusal.code) {
    case "not_found":
    case "collection_closed":
    case "deadline_passed":
      return t(`refused.${refusal.code}`)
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
    default:
      return typeof data.error === "string" && data.error && !frenchLang(locale) ? data.error : t("refused.save_failed")
  }
}

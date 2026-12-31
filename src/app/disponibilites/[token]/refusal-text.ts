// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchLang } from "@/i18n/locales"
import { checkRefusalText, type AvailabilityTexts } from "@/lib/availability-refusal-text"
import type { SaveRefusal } from "@/lib/event-availability-data"

/**
 * Why the server refused a save, in the page's language. A refusal the page does not know keeps the
 * server's sentence, which is in French; a page in another language says the general one instead.
 */
export function refusalText(t: AvailabilityTexts, locale: string, data: { error?: unknown; code?: unknown }): string {
  const refusal = data as SaveRefusal | { code: "not_found" } | { code?: undefined }
  switch (refusal.code) {
    case "not_found":
    case "collection_closed":
    case "deadline_passed":
      return t(`refused.${refusal.code}`)
    case "same_time":
    case "hour_skipped":
    case "hour_repeated":
    case "outside_event":
    case "overlap":
      return checkRefusalText(t, refusal)
    default:
      return typeof data.error === "string" && data.error && !frenchLang(locale) ? data.error : t("refused.save_failed")
  }
}

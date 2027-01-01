// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Display helpers of the second factor (pentest F6), safe in the browser (no Node import).
 */

/** Codes in a set (same as RECOVERY_CODE_COUNT on the server, which can't be imported here). */
import { currentLocale } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"

export const RECOVERY_CODE_COUNT_SHOWN = 10

export const RECOVERY_CODES_FILE_NAME = "benevol-codes-de-secours.txt"

/** The downloaded file: what it is, for which account and site, when, then one code per line. */
export function recoveryCodesFile(t: ReturnType<typeof useTranslations<"twoFactor">>, codes: string[], about: { site: string; email: string; createdAt: Date }): string {
  const date = frenchLongDate(about.createdAt)
  return [
    t("codes.file.title", { site: about.site }),
    t("codes.file.account", { email: about.email }),
    t("codes.file.created", { date }),
    "",
    ...codes,
    "",
  ].join("\n")
}

/** The digits of a typed code: spaces (non-breaking ones too) and dashes dropped. */
export function codeDigits(input: string): string {
  return input.replace(/[\s  -]/g, "")
}

/** A French date with the ordinal for the first of the month: « 1er novembre 2026 ». */
export function frenchLongDate(date: Date, timeZone?: string): string {
  return dateText(date, currentLocale(), { day: "numeric", month: "long", year: "numeric", timeZone })
}

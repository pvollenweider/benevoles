// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import type { useTranslations } from "next-intl"

/**
 * What a volunteer's two pages say of a place that is not a firm one (#374), in the words of
 * messages/fr/personal/registration-state.json (#648).
 */
export type RegistrationStateTexts = ReturnType<typeof useTranslations<"registrationState">>

/** The label of a registration's waitlist state, or null when it's a firm registration. */
export function waitlistStateText(r: { status: string; waitingPosition?: number | null }, t: RegistrationStateTexts): string | null {
  if (r.status === "waiting") return r.waitingPosition ? t("waitingAt", { position: String(r.waitingPosition) }) : t("waiting")
  if (r.status === "offered" || r.status === "requested") return t(r.status)
  return null
}

type OrgPageTexts = ReturnType<typeof useTranslations<"orgPage">>

/** The state of a registration on the page of the whole organisation; `inList`, inside a line of the absence preview. */
export function orgStatusText(r: { status: string; waitingPosition: number | null }, t: OrgPageTexts, inList = false): string {
  const group = inList ? "statusInList" : "status"
  switch (r.status) {
    case "waiting": return r.waitingPosition ? t(`${group}.waitingAt`, { position: String(r.waitingPosition) }) : t(`${group}.waiting`)
    case "offered":
    case "requested": return t(`${group}.${r.status}`)
    default: return t("status.active")
  }
}

/** « Confirme avant … » for an offered spot, in the organisation's time zone; null without a deadline. */
export function offerDeadlineText(expiresAt: string | Date | null | undefined, timeZone: string, t: RegistrationStateTexts): string | null {
  if (!expiresAt) return null
  const d = new Date(expiresAt)
  if (Number.isNaN(d.getTime())) return null
  return t("offerDeadline", {
    day: dateText(d, currentLocale(), { timeZone, weekday: "long", day: "numeric", month: "long" }),
    time: dateText(d, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit" }),
  })
}

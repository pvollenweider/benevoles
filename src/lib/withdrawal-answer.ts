// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { serverTexts } from "@/i18n/answers"
import { dateText } from "./dates"

const say = serverTexts("volunteerAnswers")

/**
 * What the volunteer just did from their personal link, said back to them by email (#809): a link
 * passed on or seen by someone else can change a registration, so the volunteer learns of it.
 */
export function withdrawalConfirmation(previousStatus: string): string {
  return say(`withdrawn.${previousStatus === "requested" || previousStatus === "waiting" || previousStatus === "offered" ? previousStatus : "other"}`)
}

/** When the change was made, in the organisation's time zone: « le 9 octobre à 14:05 ». */
export function withdrawalMoment(at: Date, timeZone: string): string {
  return say("withdrawn.moment", {
    day: dateText(at, currentLocale(), { timeZone, day: "numeric", month: "long" }),
    time: dateText(at, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit" }),
  })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import type { z } from "zod"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import availability from "../../messages/fr/personal/availability.json"
import availabilityCollection from "../../messages/fr/events/availability-collection.json"
import availabilityAnswers from "../../messages/fr/planning/availability-answers.json"
import availabilityFit from "../../messages/fr/planning/availability-fit.json"
import { absenceDetail, fitDetail, type AckMissing, type FitTexts } from "./availability-assist"
import type { CollectionTexts } from "./event-availability-text"
import { AVAILABILITY_MAX_DAYS, AVAILABILITY_MAX_RANGES_PER_DAY, submissionIssue, type AvailabilityErrorAt, type AvailabilityRefusal } from "./event-availability"
import { checkRefusalText, type AvailabilityTexts } from "./availability-refusal-text"

// The words the server itself answers or sends about availability, in French until a request carries its language (#1981).
export const frenchFit = createTranslator({ locale: DEFAULT_LOCALE, messages: { availabilityFit }, namespace: "availabilityFit" }) as unknown as FitTexts
export const frenchCollection = createTranslator({ locale: DEFAULT_LOCALE, messages: { availabilityCollection }, namespace: "availabilityCollection" }) as unknown as CollectionTexts
export const frenchAvailability = createTranslator({ locale: DEFAULT_LOCALE, messages: { availabilityAnswers }, namespace: "availabilityAnswers" }) as unknown as ReturnType<typeof useTranslations<"availabilityAnswers">>
const personTexts = createTranslator({ locale: DEFAULT_LOCALE, messages: { availability }, namespace: "availability" }) as unknown as AvailabilityTexts

/** Why dates and hours are refused, to the person asked (« tu ») or to the organisers (« vous »). */
export const refusedDaysSentence = (refusal: AvailabilityRefusal, reader: "person" | "organiser"): string =>
  // The organisers' view has the same keys, with the same values, for what `checkRefusalText` reads.
  checkRefusalText(reader === "person" ? personTexts : frenchAvailability as unknown as AvailabilityTexts, refusal)

/** The first problem of an unreadable submission, in words that suit both readers, and where it is. */
export function submissionAnswer(error: z.ZodError, body: unknown): { error: string; at?: AvailabilityErrorAt } {
  const { problem, at } = submissionIssue(error, body)
  const said = problem === "tooManyRanges" ? frenchAvailability("submission.tooManyRanges", { max: String(AVAILABILITY_MAX_RANGES_PER_DAY) })
    : problem === "tooManyDates" ? frenchAvailability("submission.tooManyDates", { max: String(AVAILABILITY_MAX_DAYS) })
      : frenchAvailability(`submission.${problem}`)
  return { error: said, ...(at ? { at } : {}) }
}

/** The shifts a refusal lists for the form: each one's availability as data and in words. */
export const outsideAnswer = (missing: readonly AckMissing[]) => missing.map(({ said, ...m }) => ({
  ...m, detail: "fromDay" in said ? absenceDetail(frenchFit, said) : fitDetail(frenchFit, said), label: frenchFit(`states.${m.state}`),
}))

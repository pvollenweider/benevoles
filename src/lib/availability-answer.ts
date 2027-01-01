// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import type { z } from "zod"
import availability from "../../messages/fr/personal/availability.json"
import availabilityEnglish from "../../messages/en/personal/availability.json"
import availabilityCollection from "../../messages/fr/events/availability-collection.json"
import availabilityCollectionEnglish from "../../messages/en/events/availability-collection.json"
import availabilityAnswers from "../../messages/fr/planning/availability-answers.json"
import availabilityAnswersEnglish from "../../messages/en/planning/availability-answers.json"
import availabilityFit from "../../messages/fr/planning/availability-fit.json"
import availabilityFitEnglish from "../../messages/en/planning/availability-fit.json"
import { absenceDetail, fitDetail, type AckMissing, type FitTexts } from "./availability-assist"
import type { CollectionTexts } from "./event-availability-text"
import { AVAILABILITY_MAX_DAYS, AVAILABILITY_MAX_RANGES_PER_DAY, submissionIssue, type AvailabilityErrorAt, type AvailabilityRefusal } from "./event-availability"
import { checkRefusalText, type AvailabilityTexts } from "./availability-refusal-text"

// The words the server itself answers or sends about availability, in the reader's language.
export const fitTexts = viewTexts("availabilityFit", { fr: availabilityFit, en: availabilityFitEnglish }) as unknown as FitTexts
export const collectionTexts = viewTexts("availabilityCollection", { fr: availabilityCollection, en: availabilityCollectionEnglish }) as unknown as CollectionTexts
export const availabilityAnswerTexts = viewTexts("availabilityAnswers", { fr: availabilityAnswers, en: availabilityAnswersEnglish })
const personTexts = viewTexts("availability", { fr: availability, en: availabilityEnglish }) as unknown as AvailabilityTexts

/** Why dates and hours are refused, to the person asked (« tu ») or to the organisers (« vous »). */
export const refusedDaysSentence = (refusal: AvailabilityRefusal, reader: "person" | "organiser"): string =>
  // The organisers' view has the same keys, with the same values, for what `checkRefusalText` reads.
  checkRefusalText(reader === "person" ? personTexts : availabilityAnswerTexts as unknown as AvailabilityTexts, refusal)

/** The first problem of an unreadable submission, in words that suit both readers, and where it is. */
export function submissionAnswer(error: z.ZodError, body: unknown): { error: string; at?: AvailabilityErrorAt } {
  const { problem, at } = submissionIssue(error, body)
  const said = problem === "tooManyRanges" ? availabilityAnswerTexts("submission.tooManyRanges", { max: String(AVAILABILITY_MAX_RANGES_PER_DAY) })
    : problem === "tooManyDates" ? availabilityAnswerTexts("submission.tooManyDates", { max: String(AVAILABILITY_MAX_DAYS) })
      : availabilityAnswerTexts(`submission.${problem}`)
  return { error: said, ...(at ? { at } : {}) }
}

/** The shifts a refusal lists for the form: each one's availability as data and in words. */
export const outsideAnswer = (missing: readonly AckMissing[]) => missing.map(({ said, ...m }) => ({
  ...m, detail: "fromDay" in said ? absenceDetail(fitTexts, said) : fitDetail(fitTexts, said), label: fitTexts(`states.${m.state}`),
}))

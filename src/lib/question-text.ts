// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { numberBounds } from "./event-questions"

/** The texts of the questions page (view `questions`), given by the screen or, on the server, by question-answer.ts. */
export type QuestionTexts = ReturnType<typeof useTranslations<"questions">>

/** Why a question can't be saved: the code of a sentence of the group `refused`, also sent by the API (`code`). */
export type QuestionRefusal = keyof (typeof import("../../messages/fr/events/questions.json"))["refused"]

/** « « Oui » ou « Peut-être » »: the answers a condition accepts, each between quotes. */
export const conditionValues = (t: QuestionTexts, values: string[]) =>
  values.map((value) => t("condition.value", { value })).reduce((first, second) => (first ? t("condition.or", { first, second }) : second), "")

/** « Si « Oui » à « Tu manges avec nous ? » »: the condition of a follow-up (#1016). */
export const conditionSentence = (t: QuestionTexts, values: string[], label: string) => t("condition.text", { values: conditionValues(t, values), label })

/** The accepted range for people: « de 1 à 10 », « 0 ou plus », « 5 au plus ». */
export function numberRangeText(t: QuestionTexts, q: { minValue?: number | null; maxValue?: number | null }): string {
  const { min, max } = numberBounds(q)
  if (max === null) return t("range.from", { min: String(min) })
  return min === 0 ? t("range.upTo", { max: String(max) }) : t("range.between", { min: String(min), max: String(max) })
}

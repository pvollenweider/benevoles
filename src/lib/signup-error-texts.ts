// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { AnswerProblem } from "./event-questions"
import type { SignupErrorTexts } from "./form-errors"
import { fieldLabelName, type NativeValidity, type SignupProblem } from "./public-signup"

/** Which sentence of messages/fr/signup-errors.json the sign-up form says for a problem (#648). */

/** « Ce poste est réservé aux personnes qui répondent Oui à « Permis de conduire ». » */
export function answerConditionText(questionLabel: string, answers: string[], t: SignupErrorTexts): string {
  return t("form.answerCondition", { question: questionLabel, answers: answers.length > 0 ? answers.reduce((first, second) => t("or", { first, second })) : "" })
}

/** What the form's own check refused (validateSignup). */
export function signupProblemText(p: SignupProblem, t: SignupErrorTexts): string {
  switch (p.code) {
    case "phoneTooLong":
    case "commentTooLong":
      return t(`form.${p.code}`, { max: String(p.max) })
    case "tooYoung": {
      const age = (s: (typeof p.shifts)[number]) => ({ shift: s.label, age: String(s.minAge) })
      if (p.shifts.length === 1) return t("form.tooYoung", age(p.shifts[0]))
      return t("form.tooYoungMany", { shifts: p.shifts.map((s) => t("form.shiftAge", age(s))).join(", ") })
    }
    case "answerCondition":
      return answerConditionText(p.questionLabel, p.answers, t)
    default:
      return t(`form.${p.code}`)
  }
}

/** An answer to the event's questions that checkAnswers refused. */
export function answerProblemText(question: string, p: AnswerProblem, t: SignupErrorTexts): string {
  switch (p.code) {
    case "tooLong":
    case "atMost":
      return t(`answer.${p.code}`, { question, max: String(p.max) })
    case "atLeast":
      return t("answer.atLeast", { question, min: String(p.min) })
    case "between":
      return t("answer.between", { question, min: String(p.min), max: String(p.max) })
    default:
      return t(`answer.${p.code}`, { question })
  }
}

const NAMED_FIELDS = ["reg-firstname", "reg-lastname", "reg-email", "reg-phone", "reg-birthdate", "reg-visibility-name"] as const

/**
 * The sentence shown under a field the browser refused (#1719). The browser's own bubble is in
 * the browser's language and does not name the field: a screen reader heard « Fill out this
 * field », or nothing. This one is in the page's language, tied to the field, and says what to do.
 * `label` comes without its note (« (facultatif) »), see fieldLabelName.
 */
export function nativeInvalidText(control: { id: string; type?: string; label: string; validity: NativeValidity }, t: SignupErrorTexts): string {
  const field = fieldLabelName(control.label)
  if (control.validity.valueMissing) {
    const named = NAMED_FIELDS.find((id) => id === control.id)
    if (named) return t(`field.${named}`)
    return field ? t("field.missing", { field }) : t("field.missingUnnamed")
  }
  if (control.validity.typeMismatch && control.type === "email") return t("field.email")
  return field ? t("field.invalid", { field }) : t("field.invalidUnnamed")
}

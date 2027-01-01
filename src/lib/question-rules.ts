// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** Why a question, or a role's condition on one, can't be saved: what the API answers organisers. On the server only. */
import { frenchAnswers } from "@/i18n/answers"
import type { EventKind } from "./event-kind"
import { answerConditionChoices, ANSWER_CONDITION_TYPES, isAnswerConditionQuestion, type AnswerConditionDependent, type AnswerConditionQuestion } from "./role-answer"
import { canBeParent, numberBounds, parentChoices, parseWholeNumber } from "./event-questions"

/** What the API answers, in the words of the event's kind (#2049). */
const answers = (kind: EventKind) => frenchAnswers("eventAnswers", kind)

const quoted = (values: string[]) => values.map((answer) => frenchAnswers("eventAnswers")("condition.quoted", { answer })).join(", ")
const names = (dependents: AnswerConditionDependent[]) => quoted(dependents.map((d) => d.roleName))

/** What the admin API refuses when a poste's condition is not a choice question asked to everyone. */
export function answerConditionSettingProblem(
  input: { questionId: string | null; answers: string[] },
  questions: AnswerConditionQuestion[],
  kind: EventKind,
): string | null {
  const say = answers(kind)
  if (!input.questionId) return input.answers.length > 0 ? say("condition.question") : null
  const question = questions.find((q) => q.id === input.questionId)
  if (!question) return say("condition.unknown")
  if (!(ANSWER_CONDITION_TYPES as readonly string[]).includes(question.type)) {
    return say("condition.type")
  }
  if (!isAnswerConditionQuestion(question)) {
    return say("condition.scope")
  }
  if (input.answers.length === 0) return say("condition.answers")
  const choices = answerConditionChoices(question)
  const unknown = input.answers.find((a) => !choices.includes(a))
  if (unknown !== undefined) return say("condition.notAChoice", { answer: unknown })
  return null
}

/**
 * Why a question can't be edited or removed while postes depend on it, or null when the edit is
 * safe. The simplest safe rule: keep it a choice question asked to every volunteer, and keep every
 * answer a poste accepts among its choices; its label may still change (the mention follows).
 */
export function questionAnswerConditionProblem(
  after: AnswerConditionQuestion,
  dependents: AnswerConditionDependent[],
  kind: EventKind,
): string | null {
  if (dependents.length === 0) return null
  const say = answers(kind)
  if (!(ANSWER_CONDITION_TYPES as readonly string[]).includes(after.type)) {
    return say("condition.keep.type", { roles: names(dependents), count: dependents.length })
  }
  if (after.parentId) {
    return say("condition.keep.followUp", { roles: names(dependents), count: dependents.length })
  }
  if ((after.displayScope ?? "event") !== "event") {
    return say("condition.keep.scope", { roles: names(dependents), count: dependents.length })
  }
  const choices = answerConditionChoices(after)
  for (const dependent of dependents) {
    const removed = dependent.reservedAnswers.find((a) => !choices.includes(a))
    if (removed !== undefined) {
      return say("condition.keep.choice", { role: dependent.roleName, answer: removed })
    }
  }
  return null
}

/** Why a question can't be deleted while postes depend on it, or null when it can. */
export function questionAnswerConditionDeletionProblem(dependents: AnswerConditionDependent[], kind: EventKind): string | null {
  if (dependents.length === 0) return null
  return answers(kind)("condition.keep.deletion", { roles: names(dependents), count: dependents.length })
}

/**
 * Why an edit of a parent can't be saved because of its follow-ups (#1016), or null: it must stay
 * a yes/no or choice question, and keep every choice a follow-up's condition uses.
 */
export function parentEditProblem(after: { type: string; options: string[] }, followUps: { label: string; showIfValues: string[] }[]): string | null {
  if (followUps.length === 0) return null
  const say = answers("benevolat")
  if (!canBeParent(after)) return say("questions.followUp.type", { question: followUps[0].label })
  const choices = parentChoices(after)
  for (const f of followUps) {
    const missing = f.showIfValues.filter((v) => !choices.includes(v))
    if (missing.length > 0) return say("questions.followUp.choices", { question: f.label, choices: quoted(missing), count: missing.length })
  }
  return null
}

/**
 * Why an edit of a question can't be saved while it has answers: its type can't change, an option
 * somebody chose can't disappear, and the bounds of a number question can't leave out an answer
 * given (#1015). Null when the edit is safe.
 */
export function questionChangeProblem(
  before: { type: string; options: string[] },
  after: { type: string; options: string[]; minValue?: number | null; maxValue?: number | null },
  usedOptions: string[],
  answerCount: number,
  kind: EventKind,
): string | null {
  if (answerCount === 0) return null
  const say = answers(kind)
  if (before.type !== after.type) return say("questions.locked.type")
  if (after.type === "number") {
    const given = usedOptions.map(parseWholeNumber).filter((n): n is number => n !== null && !Number.isNaN(n))
    if (given.length === 0) return null
    const { min, max } = numberBounds(after)
    const lowest = Math.min(...given)
    const highest = Math.max(...given)
    if (lowest < min) return say("questions.locked.min", { answer: String(lowest) })
    if (max !== null && highest > max) return say("questions.locked.max", { answer: String(highest) })
    return null
  }
  const removed = usedOptions.filter((o) => !after.options.includes(o))
  if (removed.length > 0) return say("questions.locked.choices", { choices: quoted(removed) })
  return null
}

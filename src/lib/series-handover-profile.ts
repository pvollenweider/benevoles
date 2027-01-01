// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * What the person taking over a series must give before they accept (#1923, lot 5d-3), and the
 * check of what they gave. Pure: the server reads the record, the event and the questions, then
 * judges with these functions, before the lock and again under it.
 *
 * Owner decision with Codex, 2026-12-22: the sign-up's own conditions, nothing more.
 * - A new address: first and last name.
 * - The phone when the event requires one and the record has none.
 * - The birth date when a poste that passes has a minimum age and the record has none.
 * - The event's questions asked for those postes that the person has not answered yet. Their
 *   stored answers are never shown nor replaced here: the link may have been forwarded.
 * - The organisation's convention, when it asks for one.
 * A question never opens a poste restricted by tag: the rules under lock decide that.
 */

import { isPlausibleBirthDate } from "@/lib/civil-date"
import { checkAnswers, type RefusedAnswer, type Question } from "@/lib/event-questions"
import { SIGNUP_PHONE_MAX } from "@/lib/signup-limits"
import { readerTexts } from "@/i18n/current"
import frHandover from "../../messages/fr/personal/handover.json"
import enHandover from "../../messages/en/personal/handover.json"

/** As the public sign-up bounds them. */
export const HANDOVER_NAME_MAX = 100
export const HANDOVER_PHONE_MAX = SIGNUP_PHONE_MAX

export type HandoverRecord = { phone: string | null; birthDate: Date | null }

export type HandoverNeeds = {
  /** No record for the address: the name is asked. */
  name: boolean
  phone: boolean
  /** The postes with a minimum age, said next to the field; null when not asked. */
  birthDate: { roleName: string; minAge: number }[] | null
  /** Asked, in the event's order; the server checks them with the stored answers of the others. */
  questions: Question[]
  convention: boolean
}

export function handoverNeeds(input: {
  record: HandoverRecord | null
  requirePhone: boolean
  /** The postes that pass, with their minimum age when they have one. */
  roles: { roleName: string; minAge: number | null }[]
  /** The questions asked for those postes (askedQuestions), in order. */
  asked: Question[]
  /** The ids of the questions the record already answered (a non-empty stored answer). */
  answered: Set<string>
  conventionAsked: boolean
}): HandoverNeeds {
  const ageGated = new Map<string, number>()
  for (const r of input.roles) {
    if (r.minAge == null) continue
    ageGated.set(r.roleName, Math.max(ageGated.get(r.roleName) ?? 0, r.minAge))
  }
  return {
    name: input.record === null,
    phone: input.requirePhone && !input.record?.phone?.trim(),
    birthDate: ageGated.size > 0 && !input.record?.birthDate ? [...ageGated].map(([roleName, minAge]) => ({ roleName, minAge })) : null,
    questions: input.asked.filter((q) => !input.answered.has(q.id)),
    convention: input.conventionAsked,
  }
}

/** Nothing to ask: the person can go straight to the preview. */
export function asksNothing(needs: HandoverNeeds): boolean {
  return !needs.name && !needs.phone && !needs.birthDate && needs.questions.length === 0 && !needs.convention
}

export type HandoverProfileInput = {
  firstName?: unknown
  lastName?: unknown
  phone?: unknown
  birthDate?: unknown
  answers?: unknown
  conventionAccepted?: unknown
}

export type HandoverField = "firstName" | "lastName" | "phone" | "birthDate" | "convention"

export type HandoverProfileError =
  | { field: HandoverField; message: string; code?: HandoverProfileProblem; max?: number }
  | RefusedAnswer

export type HandoverGiven = {
  firstName: string | null
  lastName: string | null
  phone: string | null
  /** "YYYY-MM-DD". */
  birthDate: string | null
  /** The answers to write: only questions the record had not answered. */
  answers: Map<string, string[]>
}

/** The sentences of the refusals; the page says its own from the code. */
export type HandoverProfileProblem = keyof typeof frHandover.profile
const problem = (field: HandoverField, code: HandoverProfileProblem): HandoverProfileError => {
  const max = code === "phoneTooLong" ? HANDOVER_PHONE_MAX : HANDOVER_NAME_MAX
  return { field, code, max, message: readerTexts({ fr: frHandover, en: enHandover }).profile[code].replace("{max}", String(max)) }
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "")

/**
 * What the person typed, checked against what is asked; only what is asked is read. `stored`: the
 * record's answers to the asked questions, so a follow-up is judged on its parent's real answer.
 */
export function readHandoverProfile(
  needs: HandoverNeeds,
  asked: Question[],
  stored: Map<string, string[]>,
  input: HandoverProfileInput,
): { ok: true; given: HandoverGiven } | { ok: false; errors: HandoverProfileError[] } {
  const errors: HandoverProfileError[] = []
  const given: HandoverGiven = { firstName: null, lastName: null, phone: null, birthDate: null, answers: new Map() }
  if (needs.name) {
    for (const field of ["firstName", "lastName"] as const) {
      const v = text(input[field])
      if (!v) errors.push(problem(field, field))
      else if (v.length > HANDOVER_NAME_MAX) errors.push(problem(field, "nameTooLong"))
      else given[field] = v
    }
  }
  if (needs.phone) {
    const v = text(input.phone)
    if (!v) errors.push(problem("phone", "phone"))
    else if (v.length > HANDOVER_PHONE_MAX) errors.push(problem("phone", "phoneTooLong"))
    else given.phone = v
  }
  if (needs.birthDate) {
    const v = text(input.birthDate)
    if (!v) errors.push(problem("birthDate", "birthDate"))
    else if (!isPlausibleBirthDate(v)) errors.push(problem("birthDate", "birthDateInvalid"))
    else given.birthDate = v
  }
  if (needs.questions.length > 0 || asked.length > 0) {
    // Only the questions asked here are read from the input; the others keep their stored answer.
    const shown = new Set(needs.questions.map((q) => q.id))
    const raw = input.answers && typeof input.answers === "object" && !Array.isArray(input.answers) ? input.answers as Record<string, unknown> : {}
    const sent = Object.fromEntries(Object.entries(raw).filter(([id]) => shown.has(id)))
    for (const id of shown) if (!Object.hasOwn(sent, id)) sent[id] = undefined
    const check = checkAnswers(asked, sent, { keep: stored })
    if (!check.ok) errors.push(...check.errors)
    else for (const [id, values] of check.values) if (shown.has(id)) given.answers.set(id, values)
  }
  if (needs.convention && input.conventionAccepted !== true) errors.push(problem("convention", "convention"))
  return errors.length > 0 ? { ok: false, errors } : { ok: true, given }
}

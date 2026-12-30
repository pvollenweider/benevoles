// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { AnswerProblem } from "./event-questions"
import type { RegistrationState } from "./registration-window"
import type { WorkloadRefusal } from "./workload-refusal"

/**
 * Why the server refused a sign-up (#648): sent as `refusal` next to the French sentence (`error`),
 * so that the page says it in its own language (src/lib/signup-error-texts.ts). It carries nothing
 * the sentence does not already say: without proof of the address, the answer must not reveal more
 * (AUTHZ-01). A code the page does not know falls back to the sentence.
 */
export type SignupRefusalReason =
  | { code: "duplicate" | "staleLink" | "busy" | "unreadable" | "charter" | "invalidShifts" | "notFound" | "tooMany" | "tooManyAddress" }
  | { code: "phone" }
  /** A field the server cannot read, that the browser let through: « lea@exemple ». */
  | { code: "invalid"; field: "email" | "birthDate" | "other" }
  | { code: "phoneTooLong" | "commentTooLong"; max: number }
  | { code: "window"; reason: Extract<RegistrationState, { open: false }>["reason"]; opensAt: string | null; timeZone: string }
  | { code: "shiftFull" | "shiftEnded" | "shiftStarted"; shift: string }
  | { code: "shiftNotOpenYet"; shift: string; opensOn: string }
  | { code: "overlap"; first: string; second: string }
  /** The held shift's label; null when it must not be named (#1145). */
  | { code: "overlapHeld"; shift: string | null }
  | { code: "reservedRole"; role: string; invited: boolean }
  | { code: "roleLimit"; role: string; max: number; held: number; asked: number }
  | { code: "birthDate"; shifts: { label: string; minAge: number | null }[] }
  | { code: "tooYoung"; shifts: { label: string; minAge: number | null }[] }
  /** In the order of the answer's `questionErrors`. */
  | { code: "answers"; answers: { question: string; problem: AnswerProblem }[] }
  /** Same order too; `question` is null once the question is gone. */
  | { code: "conditions"; conditions: ({ question: string; answers: string[] } | { question: null })[] }
  /** Breaks and workload (#1171). */
  | WorkloadRefusal

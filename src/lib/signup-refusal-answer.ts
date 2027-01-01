// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { serverTexts } from "@/i18n/answers"
import type { RefusedAnswer } from "./event-questions"
import { answerProblemText, refusalSentences } from "./signup-error-texts"
import type { SignupRefusal } from "./signup-eligibility"
import type { SignupRefusalReason } from "./signup-refusal"
import { workloadTexts } from "./workload-answer"

const errors = serverTexts("signupErrors")
const page = serverTexts("eventPage")

/** The sentence sent next to a refusal's code (#1981): the page's own, in the reader's language. */
export const refusalTexts = (reason: SignupRefusalReason): string => refusalSentences(reason, errors, page, workloadTexts)?.join(" ") ?? errors("refusal.invalid.other")

/** The HTTP answer to a refusal: its sentence, its code, and what the page needs besides. */
export const refused = (status: number, refusal: SignupRefusalReason, extra: Record<string, unknown> = {}): SignupRefusal => ({ status, body: { error: refusalTexts(refusal), ...extra, refusal } })

/** What the routes answer with: the sentence of each refused answer, without its code. */
export const refusedAnswerMessages = (refused: RefusedAnswer[]) => refused.map(({ questionId, question, problem }) => ({ questionId, message: answerProblemText(question, problem, errors) }))

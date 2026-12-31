// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import questions from "../../messages/fr/events/questions.json"
import type { QuestionRefusal, QuestionTexts } from "./question-text"

// The words the server itself answers or writes about the questions (refusals, CSV, print sheets,
// assistants), in French until a request carries its language (#1981).
export const frenchQuestions = createTranslator({ locale: DEFAULT_LOCALE, messages: { questions }, namespace: "questions" }) as unknown as QuestionTexts

/** A refusal as the API answers it: the sentence, and its code for the editor to find the field. */
export const refusalBody = (code: QuestionRefusal) => ({ error: frenchQuestions(`refused.${code}`), code })

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/events/questions.json"
import activityEnglish from "../../messages/en/activity/events/questions.json"
import questions from "../../messages/fr/events/questions.json"
import questionsEnglish from "../../messages/en/events/questions.json"
import type { EventKind } from "./event-kind"
import type { QuestionRefusal } from "./question-text"

/** The words the server itself answers or writes about the questions (refusals, CSV, print sheets), for the event's kind. */
export const questionTexts = viewTextsByKind("questions", { fr: questions, en: questionsEnglish }, { fr: activity, en: activityEnglish })
/** The usual ones, for the assistants. */
export const questionsTexts = questionTexts("benevolat")

/** A refusal as the API answers it: the sentence, and its code for the editor to find the field. */
export const refusalBody = (code: QuestionRefusal, kind: EventKind = "benevolat") => ({ error: questionTexts(kind)(`refused.${code}`), code })

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import { shiftProblemText } from "./shift-problem-text"
import type { ShiftProblem } from "./shift-problems"
import activity from "../../messages/fr/activity/planning/shift-fields.json"
import activityEnglish from "../../messages/en/activity/planning/shift-fields.json"
import shiftFields from "../../messages/fr/planning/shift-fields.json"
import shiftFieldsEnglish from "../../messages/en/planning/shift-fields.json"
import type { EventKind } from "./event-kind"

// The refusals of a shift in what the server itself answers, in the reader's language.
const byKind = viewTextsByKind("shiftFields", { fr: shiftFields, en: shiftFieldsEnglish }, { fr: activity, en: activityEnglish })
export const shiftFieldsTexts = byKind("benevolat")

/** The same, in the words of the event's kind (#2049). */
export const shiftFieldTexts = byKind

/** The sentence of a refusal, in an answer of the server. */
export const shiftProblemTexts = (problem: ShiftProblem, kind: EventKind = "benevolat"): string => shiftProblemText(shiftFieldTexts(kind), problem)

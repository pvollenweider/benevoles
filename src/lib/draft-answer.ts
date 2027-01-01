// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/planning/draft-answers.json"
import activityEnglish from "../../messages/en/activity/planning/draft-answers.json"
import draftAnswers from "../../messages/fr/planning/draft-answers.json"
import draftAnswersEnglish from "../../messages/en/planning/draft-answers.json"

// What the server answers and shows about the assignments prepared as drafts, in the reader's language.
const byKind = viewTextsByKind("draftAnswers", { fr: draftAnswers, en: draftAnswersEnglish }, { fr: activity, en: activityEnglish })
export const draftsTexts = byKind("benevolat")

/** The same, in the words of the event's kind (#2049). */
export const draftTexts = byKind

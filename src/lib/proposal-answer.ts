// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import proposalAnswers from "../../messages/fr/planning/proposal-answers.json"
import proposalAnswersEnglish from "../../messages/en/planning/proposal-answers.json"

// What the server answers about the assignment proposals, in the reader's language.
export const proposalsTexts = viewTexts("proposalAnswers", { fr: proposalAnswers, en: proposalAnswersEnglish })

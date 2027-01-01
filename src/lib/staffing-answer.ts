// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import staffing from "../../messages/fr/planning/staffing.json"
import staffingEnglish from "../../messages/en/planning/staffing.json"
import staffingState from "../../messages/fr/planning/staffing-state.json"
import staffingStateEnglish from "../../messages/en/planning/staffing-state.json"

// The words of the places in what the server itself writes (assistants, printed sheets), in the
// reader's language.
export const staffingTexts = viewTexts("staffing", { fr: staffing, en: staffingEnglish })

export const staffingStateTexts = viewTexts("staffingState", { fr: staffingState, en: staffingStateEnglish })

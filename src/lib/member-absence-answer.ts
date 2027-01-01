// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import memberAbsences from "../../messages/fr/members/member-absences.json"
import memberAbsencesEnglish from "../../messages/en/members/member-absences.json"

// Why a member's absence is refused, in the reader's language.
export const absencesTexts = viewTexts("memberAbsences", { fr: memberAbsences, en: memberAbsencesEnglish })

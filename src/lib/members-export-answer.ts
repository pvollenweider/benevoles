// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import membersExport from "../../messages/fr/members/members-export.json"
import membersExportEnglish from "../../messages/en/members/members-export.json"

// The columns and words of the members' exports, in the reader's language.
export const membersExportTexts = viewTexts("membersExport", { fr: membersExport, en: membersExportEnglish })

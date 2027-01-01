// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import common from "../../messages/fr/shared/common.json"
import commonEnglish from "../../messages/en/shared/common.json"

// Hours and moments in words in the refusals, emails and lists the server writes, in the reader's language.
export const timesTexts = viewTexts("common", { fr: common, en: commonEnglish })

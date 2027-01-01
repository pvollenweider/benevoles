// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import { LOGO_MIN_SIDE, type LogoProblem } from "./org-logo"
import orgSettings from "../../messages/fr/settings/org-settings.json"
import orgSettingsEnglish from "../../messages/en/settings/org-settings.json"

// The refusals of a logo, in the reader's language.
const say = viewTexts("orgSettings", { fr: orgSettings, en: orgSettingsEnglish })

/** What the upload route answers for a refused logo. */
export const logoRefusal = (problem: LogoProblem): string => say(`logo.errors.${problem}`, { min: LOGO_MIN_SIDE })

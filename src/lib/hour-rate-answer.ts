// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import { MAX_HOUR_RATE, type HourRateProblem } from "./volunteer-hour-value"
import orgSettings from "../../messages/fr/settings/org-settings.json"
import orgSettingsEnglish from "../../messages/en/settings/org-settings.json"

// The refusal of an hourly rate, in the reader's language.
const say = viewTexts("orgSettings", { fr: orgSettings, en: orgSettingsEnglish })

export const hourRateRefusal = (problem: HourRateProblem): string => say(`rate.errors.${problem}`, { max: MAX_HOUR_RATE })

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import posteSettings from "../../messages/fr/planning/poste-settings.json"
import posteSettingsEnglish from "../../messages/en/planning/poste-settings.json"

// The refusals of the postes' settings, in the reader's language.
export const posteSettingsTexts = viewTexts("posteSettings", { fr: posteSettings, en: posteSettingsEnglish })

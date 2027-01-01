// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import places from "../../messages/fr/planning/places.json"
import placesEnglish from "../../messages/en/planning/places.json"

// The refusals about the places, in the reader's language.
export const placesTexts = viewTexts("places", { fr: places, en: placesEnglish })

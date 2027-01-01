// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/planning/sectors.json"
import activityEnglish from "../../messages/en/activity/planning/sectors.json"
import sectors from "../../messages/fr/planning/sectors.json"
import sectorsEnglish from "../../messages/en/planning/sectors.json"

// The words of the sectors in what the server itself writes (exports, printed sheets), in the
// reader's language.
const byKind = viewTextsByKind("sectors", { fr: sectors, en: sectorsEnglish }, { fr: activity, en: activityEnglish })
export const sectorsTexts = byKind("benevolat")

/** The same, in the words of the event's kind (#2049). */
export const sectorTexts = byKind

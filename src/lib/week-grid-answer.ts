// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/events/week-grid.json"
import activityEnglish from "../../messages/en/activity/events/week-grid.json"
import weekGrid from "../../messages/fr/events/week-grid.json"
import weekGridEnglish from "../../messages/en/events/week-grid.json"

/** The week as a spreadsheet, written by the server in the words of the event's kind. */
export const weekGridTexts = viewTextsByKind("weekGrid", { fr: weekGrid, en: weekGridEnglish }, { fr: activity, en: activityEnglish })

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/events/print-sheets.json"
import activityEnglish from "../../messages/en/activity/events/print-sheets.json"
import printSheets from "../../messages/fr/events/print-sheets.json"
import printSheetsEnglish from "../../messages/en/events/print-sheets.json"

/** The printed sheets, written by the server in the words of the event's kind. */
export const sheetTexts = viewTextsByKind("printSheets", { fr: printSheets, en: printSheetsEnglish }, { fr: activity, en: activityEnglish })

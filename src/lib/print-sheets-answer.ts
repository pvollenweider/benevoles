// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsByKind } from "@/i18n/texts-by-kind"
import activity from "../../messages/fr/activity/events/print-sheets.json"
import printSheets from "../../messages/fr/events/print-sheets.json"

/** The printed sheets, written by the server in the words of the event's kind. */
export const sheetTexts = textsByKind("printSheets", printSheets, activity)

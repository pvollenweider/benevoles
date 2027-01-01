// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsByKind } from "@/i18n/texts-by-kind"
import activity from "../../messages/fr/activity/events/attendance-export.json"
import attendanceExport from "../../messages/fr/events/attendance-export.json"

/** The attendance spreadsheet, written by the server in the words of the event's kind. */
export const attendanceTexts = textsByKind("attendanceExport", attendanceExport, activity)

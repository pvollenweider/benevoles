// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/events/attendance-export.json"
import activityEnglish from "../../messages/en/activity/events/attendance-export.json"
import attendanceExport from "../../messages/fr/events/attendance-export.json"
import attendanceExportEnglish from "../../messages/en/events/attendance-export.json"

/** The attendance spreadsheet, written by the server in the words of the event's kind. */
export const attendanceTexts = viewTextsByKind("attendanceExport", { fr: attendanceExport, en: attendanceExportEnglish }, { fr: activity, en: activityEnglish })

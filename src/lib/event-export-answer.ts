// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/events/event-export.json"
import activityEnglish from "../../messages/en/activity/events/event-export.json"
import eventExport from "../../messages/fr/events/event-export.json"
import eventExportEnglish from "../../messages/en/events/event-export.json"

/** The event's export, written by the server in the words of its kind. */
export const exportTexts = viewTextsByKind("eventExport", { fr: eventExport, en: eventExportEnglish }, { fr: activity, en: activityEnglish })

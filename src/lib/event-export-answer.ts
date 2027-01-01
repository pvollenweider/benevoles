// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsByKind } from "@/i18n/texts-by-kind"
import activity from "../../messages/fr/activity/events/event-export.json"
import eventExport from "../../messages/fr/events/event-export.json"

/** The event's export, written by the server in the words of its kind. */
export const exportTexts = textsByKind("eventExport", eventExport, activity)

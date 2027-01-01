// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsByKind } from "@/i18n/texts-by-kind"
import activity from "../../messages/fr/activity/events/print-badges.json"
import printBadges from "../../messages/fr/events/print-badges.json"

/** The printed badges, written by the server in the words of the event's kind. */
export const badgeTexts = textsByKind("printBadges", printBadges, activity)

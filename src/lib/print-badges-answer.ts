// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/events/print-badges.json"
import activityEnglish from "../../messages/en/activity/events/print-badges.json"
import printBadges from "../../messages/fr/events/print-badges.json"
import printBadgesEnglish from "../../messages/en/events/print-badges.json"

/** The printed badges, written by the server in the words of the event's kind. */
export const badgeTexts = viewTextsByKind("printBadges", { fr: printBadges, en: printBadgesEnglish }, { fr: activity, en: activityEnglish })

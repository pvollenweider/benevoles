// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import teamCalendarFeed from "../../messages/fr/workspace/team-calendar-feed.json"
import teamCalendarFeedEnglish from "../../messages/en/workspace/team-calendar-feed.json"

// The team's calendar is written by the server, in the reader's language.
export const teamCalendarTexts = viewTexts("teamCalendarFeed", { fr: teamCalendarFeed, en: teamCalendarFeedEnglish })

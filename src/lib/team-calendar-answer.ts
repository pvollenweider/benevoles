// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import teamCalendarFeed from "../../messages/fr/workspace/team-calendar-feed.json"

// The team's calendar is written by the server, in French until a request carries its language (#1981).
export const frenchTeamCalendar = createTranslator({ locale: DEFAULT_LOCALE, messages: { teamCalendarFeed }, namespace: "teamCalendarFeed" }) as unknown as ReturnType<typeof useTranslations<"teamCalendarFeed">>

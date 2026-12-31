// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import weekGrid from "../../messages/fr/events/week-grid.json"

// The week as a spreadsheet is written by the server, in French until a request carries its language (#1981).
export const frenchWeekGrid = createTranslator({ locale: DEFAULT_LOCALE, messages: { weekGrid }, namespace: "weekGrid" }) as unknown as ReturnType<typeof useTranslations<"weekGrid">>

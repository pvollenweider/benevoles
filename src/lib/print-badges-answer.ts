// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import printBadges from "../../messages/fr/events/print-badges.json"

// The badges are written by the server, in French until a request carries its language (#1981).
export const frenchBadges = createTranslator({ locale: DEFAULT_LOCALE, messages: { printBadges }, namespace: "printBadges" }) as unknown as ReturnType<typeof useTranslations<"printBadges">>

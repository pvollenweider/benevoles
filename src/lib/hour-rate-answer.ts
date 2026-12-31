// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { MAX_HOUR_RATE, type HourRateProblem } from "./volunteer-hour-value"
import orgSettings from "../../messages/fr/settings/org-settings.json"

// The refusal of an hourly rate, in French until the server's answers carry a language (#1981).
const say = createTranslator({ locale: DEFAULT_LOCALE, messages: { orgSettings }, namespace: "orgSettings" }) as unknown as ReturnType<typeof useTranslations<"orgSettings">>

export const hourRateRefusal = (problem: HourRateProblem): string => say(`rate.errors.${problem}`, { max: MAX_HOUR_RATE })

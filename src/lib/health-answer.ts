// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import operatorHealth from "../../messages/fr/operator/operator-health.json"

// The words of the health page in an alert to the operator, sent by a cron: no page, no language (#1981).
export const frenchHealth = createTranslator({ locale: DEFAULT_LOCALE, messages: { operatorHealth }, namespace: "operatorHealth" }) as unknown as ReturnType<typeof useTranslations<"operatorHealth">>

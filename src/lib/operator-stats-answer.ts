// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import operatorStats from "../../messages/fr/operator/operator-stats.json"

// The sentence the nightly job gives in its answer, in French until it carries a language (#1981).
export const frenchOperatorStats = createTranslator({ locale: DEFAULT_LOCALE, messages: { operatorStats }, namespace: "operatorStats" }) as unknown as ReturnType<typeof useTranslations<"operatorStats">>

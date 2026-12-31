// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import operatorInactivityStatus from "../../messages/fr/operator/operator-inactivity-status.json"

// The operator's alerts about the check of unused spaces, in French until they carry a language (#1981).
export const frenchInactivity = createTranslator({ locale: DEFAULT_LOCALE, messages: { operatorInactivityStatus }, namespace: "operatorInactivityStatus" }) as unknown as ReturnType<typeof useTranslations<"operatorInactivityStatus">>

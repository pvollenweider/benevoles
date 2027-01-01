// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import common from "../../messages/fr/shared/common.json"

// Hours and moments in words in the refusals, emails and lists the server writes, in French until they carry a language (#1981).
export const frenchTimes = createTranslator({ locale: DEFAULT_LOCALE, messages: { common }, namespace: "common" }) as unknown as ReturnType<typeof useTranslations<"common">>

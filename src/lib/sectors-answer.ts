// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import sectors from "../../messages/fr/planning/sectors.json"

// The words of the sectors in what the server itself writes (exports, printed sheets), in French until
// a request carries its language (#1981).
export const frenchSectors = createTranslator({ locale: DEFAULT_LOCALE, messages: { sectors }, namespace: "sectors" }) as unknown as ReturnType<typeof useTranslations<"sectors">>

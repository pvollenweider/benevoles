// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import posteSettings from "../../messages/fr/planning/poste-settings.json"

// The refusals of the postes' settings, in French until a request carries its language (#1981).
export const frenchPosteSettings = createTranslator({ locale: DEFAULT_LOCALE, messages: { posteSettings }, namespace: "posteSettings" }) as unknown as ReturnType<typeof useTranslations<"posteSettings">>

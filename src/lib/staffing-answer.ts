// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import staffing from "../../messages/fr/planning/staffing.json"
import staffingState from "../../messages/fr/planning/staffing-state.json"

// The words of the places in what the server itself writes (assistants, printed sheets), in French
// until a request carries its language (#1981).
export const frenchStaffing = createTranslator({ locale: DEFAULT_LOCALE, messages: { staffing }, namespace: "staffing" }) as unknown as ReturnType<typeof useTranslations<"staffing">>

export const frenchStaffingState = createTranslator({ locale: DEFAULT_LOCALE, messages: { staffingState }, namespace: "staffingState" }) as unknown as ReturnType<typeof useTranslations<"staffingState">>

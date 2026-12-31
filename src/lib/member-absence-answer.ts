// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import memberAbsences from "../../messages/fr/members/member-absences.json"

// Why a member's absence is refused, in French until a request carries its language (#1981).
export const frenchAbsences = createTranslator({ locale: DEFAULT_LOCALE, messages: { memberAbsences }, namespace: "memberAbsences" }) as unknown as ReturnType<typeof useTranslations<"memberAbsences">>

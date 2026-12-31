// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import membersExport from "../../messages/fr/members/members-export.json"

// The columns and words of the members' exports, in French until a request carries its language (#1981).
export const frenchMembersExport = createTranslator({ locale: DEFAULT_LOCALE, messages: { membersExport }, namespace: "membersExport" }) as unknown as ReturnType<typeof useTranslations<"membersExport">>

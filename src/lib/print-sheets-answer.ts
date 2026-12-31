// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import printSheets from "../../messages/fr/events/print-sheets.json"

// The printed sheets are written by the server, in French until a request carries its language (#1981).
export const frenchSheets = createTranslator({ locale: DEFAULT_LOCALE, messages: { printSheets }, namespace: "printSheets" }) as unknown as ReturnType<typeof useTranslations<"printSheets">>

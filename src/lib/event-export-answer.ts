// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import eventExport from "../../messages/fr/events/event-export.json"

// The full export is written by the server, in French until a request carries its language (#1981).
export const frenchExport = createTranslator({ locale: DEFAULT_LOCALE, messages: { eventExport }, namespace: "eventExport" }) as unknown as ReturnType<typeof useTranslations<"eventExport">>

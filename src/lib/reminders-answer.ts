// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import reminders from "../../messages/fr/communication/reminders.json"

// The words of the automatic reminders in what the server itself answers or logs, in French until a
// request carries its language (#1981).
export const frenchReminders = createTranslator({ locale: DEFAULT_LOCALE, messages: { reminders }, namespace: "reminders" }) as unknown as ReturnType<typeof useTranslations<"reminders">>

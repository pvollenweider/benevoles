// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import emailLog from "../../messages/fr/communication/email-log.json"

// The words of the emails' log in what the server itself writes (a member's data export), in French
// until a request carries its language (#1981).
export const frenchEmailLog = createTranslator({ locale: DEFAULT_LOCALE, messages: { emailLog }, namespace: "emailLog" }) as unknown as ReturnType<typeof useTranslations<"emailLog">>

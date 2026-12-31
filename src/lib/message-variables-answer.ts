// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import messageVariables from "../../messages/fr/communication/message-variables.json"

// Why a message cannot be sent, in what the server itself answers or logs, in French until a
// request carries its language (#1981).
export const frenchMessageVariables = createTranslator({ locale: DEFAULT_LOCALE, messages: { messageVariables }, namespace: "messageVariables" }) as unknown as ReturnType<typeof useTranslations<"messageVariables">>

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import targetedMessage from "../../messages/fr/communication/targeted-message.json"

// The words of the targeted and scheduled messages in what the server itself answers, logs or keeps
// with the message, in French until a request carries its language (#1981).
export const frenchTargetedMessage = createTranslator({ locale: DEFAULT_LOCALE, messages: { targetedMessage }, namespace: "targetedMessage" }) as unknown as ReturnType<typeof useTranslations<"targetedMessage">>

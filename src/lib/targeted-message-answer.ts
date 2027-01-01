// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { withChanges } from "@/i18n/changes"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import activity from "../../messages/fr/activity/communication/targeted-message.json"
import targetedMessage from "../../messages/fr/communication/targeted-message.json"
import type { EventKind } from "./event-kind"

// The words of the targeted and scheduled messages in what the server itself answers, logs or keeps
// with the message, in French until a request carries its language (#1981).
const texts = (messages: { targetedMessage: typeof targetedMessage }) => createTranslator({ locale: DEFAULT_LOCALE, messages, namespace: "targetedMessage" }) as unknown as ReturnType<typeof useTranslations<"targetedMessage">>
export const frenchTargetedMessage = texts({ targetedMessage })
const forActivity = texts({ targetedMessage: withChanges(targetedMessage, activity) })

/** The same, in the words of the event's kind (#2049). */
export const targetedMessageTexts = (kind: EventKind) => (kind === "activite" ? forActivity : frenchTargetedMessage)

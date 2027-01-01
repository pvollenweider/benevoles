// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { withChanges } from "@/i18n/changes"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import activity from "../../messages/fr/activity/communication/message-variables.json"
import messageVariables from "../../messages/fr/communication/message-variables.json"
import type { EventKind } from "./event-kind"

// Why a message cannot be sent, in what the server itself answers or logs, in French until a
// request carries its language (#1981).
const texts = (messages: { messageVariables: typeof messageVariables }) => createTranslator({ locale: DEFAULT_LOCALE, messages, namespace: "messageVariables" }) as unknown as ReturnType<typeof useTranslations<"messageVariables">>
export const frenchMessageVariables = texts({ messageVariables })
const forActivity = texts({ messageVariables: withChanges(messageVariables, activity) })

/** The same, in the words of the event's kind (#2049). */
export const messageVariableTexts = (kind: EventKind) => (kind === "activite" ? forActivity : frenchMessageVariables)

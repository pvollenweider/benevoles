// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/communication/message-variables.json"
import activityEnglish from "../../messages/en/activity/communication/message-variables.json"
import messageVariables from "../../messages/fr/communication/message-variables.json"
import messageVariablesEnglish from "../../messages/en/communication/message-variables.json"

/** Why a message cannot be sent, in what the server answers or logs: the reader's language, and the words of the event's kind (#2049). */
export const messageVariableTexts = viewTextsByKind("messageVariables", { fr: messageVariables, en: messageVariablesEnglish }, { fr: activity, en: activityEnglish })

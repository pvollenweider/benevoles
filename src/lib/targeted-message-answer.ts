// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTextsByKind } from "@/i18n/spoken-texts"
import activity from "../../messages/fr/activity/communication/targeted-message.json"
import activityEnglish from "../../messages/en/activity/communication/targeted-message.json"
import targetedMessage from "../../messages/fr/communication/targeted-message.json"
import targetedMessageEnglish from "../../messages/en/communication/targeted-message.json"

// The words of the targeted and scheduled messages in what the server itself answers, logs or keeps
// with the message, in the reader's language.
const byKind = viewTextsByKind("targetedMessage", { fr: targetedMessage, en: targetedMessageEnglish }, { fr: activity, en: activityEnglish })
export const targetedMessageAnswerTexts = byKind("benevolat")

/** The same, in the words of the event's kind (#2049). */
export const targetedMessageTexts = byKind

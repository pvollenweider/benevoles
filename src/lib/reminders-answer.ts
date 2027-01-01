// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import reminders from "../../messages/fr/communication/reminders.json"
import remindersEnglish from "../../messages/en/communication/reminders.json"

// The words of the automatic reminders in what the server itself answers, in the
// reader's language.
export const remindersTexts = viewTexts("reminders", { fr: reminders, en: remindersEnglish })

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import emailLog from "../../messages/fr/communication/email-log.json"
import emailLogEnglish from "../../messages/en/communication/email-log.json"

// The words of the emails' log in what the server itself writes (a member's data export), in the
// reader's language.
export const emailLogTexts = viewTexts("emailLog", { fr: emailLog, en: emailLogEnglish })

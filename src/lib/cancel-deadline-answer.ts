// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import cancelDeadline from "../../messages/fr/shared/cancel-deadline.json"
import cancelDeadlineEnglish from "../../messages/en/shared/cancel-deadline.json"

// The deadline in the emails and the refusals of the server, in the reader's language.
export const cancelDeadlineTexts = viewTexts("cancelDeadline", { fr: cancelDeadline, en: cancelDeadlineEnglish })

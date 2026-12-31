// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import draftAnswers from "../../messages/fr/planning/draft-answers.json"

// What the server answers and shows about the assignments prepared as drafts, in French until a request carries its language (#1981).
export const frenchDrafts = createTranslator({ locale: DEFAULT_LOCALE, messages: { draftAnswers }, namespace: "draftAnswers" }) as unknown as ReturnType<typeof useTranslations<"draftAnswers">>

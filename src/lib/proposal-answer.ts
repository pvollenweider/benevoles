// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import proposalAnswers from "../../messages/fr/planning/proposal-answers.json"

// What the server answers about the assignment proposals, in French until a request carries its language (#1981).
export const frenchProposals = createTranslator({ locale: DEFAULT_LOCALE, messages: { proposalAnswers }, namespace: "proposalAnswers" }) as unknown as ReturnType<typeof useTranslations<"proposalAnswers">>

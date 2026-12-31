// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { shiftProblemText } from "./shift-problem-text"
import type { ShiftProblem } from "./shift-problems"
import shiftFields from "../../messages/fr/planning/shift-fields.json"

// The refusals of a shift in what the server itself answers, in French until a request carries its
// language (#1981).
export const frenchShiftFields = createTranslator({ locale: DEFAULT_LOCALE, messages: { shiftFields }, namespace: "shiftFields" }) as unknown as ReturnType<typeof useTranslations<"shiftFields">>

/** The sentence of a refusal, in an answer of the server. */
export const frenchShiftProblem = (problem: ShiftProblem): string => shiftProblemText(frenchShiftFields, problem)

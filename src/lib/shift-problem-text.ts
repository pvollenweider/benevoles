// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import type { ShiftProblem } from "./shift-problems"

/** The texts the forms of shifts share (view `shiftFields`), given by the page or, on the server, by shift-problem-answer.ts. */
export type ShiftFieldsTexts = ReturnType<typeof useTranslations<"shiftFields">>

/** The sentence of a refusal. */
export const shiftProblemText = (t: ShiftFieldsTexts, { code, values }: ShiftProblem): string => t(`problems.${code}` as "problems.sameTimes", values as never)

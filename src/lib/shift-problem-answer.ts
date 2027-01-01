// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { withChanges } from "@/i18n/changes"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { shiftProblemText } from "./shift-problem-text"
import type { ShiftProblem } from "./shift-problems"
import activity from "../../messages/fr/activity/planning/shift-fields.json"
import shiftFields from "../../messages/fr/planning/shift-fields.json"
import type { EventKind } from "./event-kind"

// The refusals of a shift in what the server itself answers, in French until a request carries its
// language (#1981).
const texts = (messages: { shiftFields: typeof shiftFields }) => createTranslator({ locale: DEFAULT_LOCALE, messages, namespace: "shiftFields" }) as unknown as ReturnType<typeof useTranslations<"shiftFields">>
export const frenchShiftFields = texts({ shiftFields })
const forActivity = texts({ shiftFields: withChanges(shiftFields, activity) })

/** The same, in the words of the event's kind (#2049). */
export const shiftFieldTexts = (kind: EventKind) => (kind === "activite" ? forActivity : frenchShiftFields)

/** The sentence of a refusal, in an answer of the server. */
export const frenchShiftProblem = (problem: ShiftProblem, kind: EventKind = "benevolat"): string => shiftProblemText(shiftFieldTexts(kind), problem)

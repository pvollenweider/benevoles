// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { AUTO_APPROVAL_DAILY_CEILING, autoApprovalDayLabel, autoApprovalMaxDay, autoApprovalUntilProblem } from "./auto-approval"
import operatorSignup from "../../messages/fr/operator/operator-signup.json"

// The refusals of the automatic validation, in French until the server's answers carry a language (#1981).
const say = createTranslator({ locale: DEFAULT_LOCALE, messages: { operatorSignup }, namespace: "operatorSignup" }) as unknown as ReturnType<typeof useTranslations<"operatorSignup">>

/** Refusal of a new activation while the current UTC day's budget is already spent. */
export const AUTO_APPROVAL_CEILING_REACHED = say("auto.ceilingReached", { count: AUTO_APPROVAL_DAILY_CEILING })
/** The message of a date the route accepts but that would not read back as an active option. */
export const AUTO_APPROVAL_UNTIL_REFUSED = say("auto.untilRefused")
/** The answer of every route on a self-hosted instance, where the section is hidden. */
export const AUTO_APPROVAL_HOSTED_ONLY = say("auto.hostedOnly")

/** Why the route refuses the end day it was given; null when it can be used. */
export function autoApprovalUntilError(until: unknown, now: Date): string | null {
  const problem = autoApprovalUntilProblem(until, now)
  if (!problem) return null
  return problem === "missing" ? say("auto.missing") : say("auto.range", { max: autoApprovalDayLabel(autoApprovalMaxDay(now)) })
}

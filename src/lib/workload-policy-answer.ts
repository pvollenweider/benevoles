// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import workloadProtection from "../../messages/fr/events/workload-protection.json"
import type { PolicyProblem } from "./workload-policy"
import { problemText, type ProtectionTexts } from "./workload-policy-texts"

// Apart from workload-policy-texts.ts, so that a page does not load the whole French file with it.
const french = createTranslator({ locale: DEFAULT_LOCALE, messages: { workloadProtection }, namespace: "workloadProtection" }) as unknown as ProtectionTexts

/** What a route answers: each problem as data, and its French sentence for a page loaded before a deployment. */
export function answeredProblems(problems: PolicyProblem[]): { error: string; problems: (PolicyProblem & { message: string })[] } {
  const said = problems.map((p) => ({ ...p, message: problemText(french, p.say) }))
  return { error: said[0].message, problems: said }
}

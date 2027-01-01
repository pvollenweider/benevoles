// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import workloadProtection from "../../messages/fr/events/workload-protection.json"
import workloadProtectionEnglish from "../../messages/en/events/workload-protection.json"
import type { PolicyProblem } from "./workload-policy"
import { problemText, type ProtectionTexts } from "./workload-policy-texts"

// Apart from workload-policy-texts.ts, so that a page does not load the whole file with it.
const say = viewTexts("workloadProtection", { fr: workloadProtection, en: workloadProtectionEnglish }) as unknown as ProtectionTexts

/** What a route answers: each problem as data, and its sentence for a page loaded before a deployment. */
export function answeredProblems(problems: PolicyProblem[]): { error: string; problems: (PolicyProblem & { message: string })[] } {
  const said = problems.map((p) => ({ ...p, message: problemText(say, p.say) }))
  return { error: said[0].message, problems: said }
}

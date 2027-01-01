// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import type { RefusedVerdict, ScheduleEditCause, ScheduleEditRefusal } from "./workload-guard"
import type { FindingPolicy, WorkloadFinding } from "./workload-policy"
import { workloadFactText } from "./workload-texts"
import workload from "../../messages/fr/shared/workload.json"
import workloadEnglish from "../../messages/en/shared/workload.json"
import workloadAnswers from "../../messages/fr/planning/workload-answers.json"
import workloadAnswersEnglish from "../../messages/en/planning/workload-answers.json"

// What the server answers about breaks and workload (#465, #1171), in the reader's language.
export const workloadTexts = viewTexts("workload", { fr: workload, en: workloadEnglish })
export const workloadAnswerTexts = viewTexts("workloadAnswers", { fr: workloadAnswers, en: workloadAnswersEnglish })

/** A finding as the organiser reads it. */
export const findingSentence = (finding: WorkloadFinding, policy: FindingPolicy): string => workloadFactText({ kind: "finding", finding, policy }, workloadTexts, "organiser")

/** The verdict as a refusal error: one specific sentence (the first finding), and every finding for the page. */
export function workloadRefusalBody(verdict: RefusedVerdict, lead: string): { error: string; code: "workload"; workload: string[] } {
  if (verdict.reason !== "findings") {
    const error = verdict.reason === "incomplete" ? workloadTexts("incomplete") : workloadTexts("refusal.birthdate")
    return { error, code: "workload", workload: [error] }
  }
  const workload = verdict.findings.map((f) => findingSentence(f, verdict.policy))
  const said = { lead, first: workload[0] }
  return { error: workload.length > 1 ? workloadTexts("refusal.several", { ...said, count: workload.length - 1 }) : workloadTexts("refusal.one", said), code: "workload", workload }
}

/** The organiser's refusal of an edit: who, and the first limit broken for each. */
export function scheduleEditRefusalBody(refusals: ScheduleEditRefusal[], cause: ScheduleEditCause = "hours"): { error: string; code: "workload"; workload: string[] } {
  const workload = refusals.map(({ name, verdict }) => {
    if (verdict.reason === "incomplete") return workloadTexts("incomplete")
    return workloadAnswerTexts("line", { name, problem: verdict.reason === "birthdate" ? workloadTexts("refusal.birthdate") : findingSentence(verdict.findings[0], verdict.policy) })
  })
  return { error: workloadAnswerTexts("edit", { cause, count: refusals.length, name: refusals[0].name, first: workload[0] }), code: "workload", workload }
}

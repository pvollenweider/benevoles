// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Isolation of the nightly cleanup's steps (#1832): one step that throws is reported under
 * `cleanup.<name>`, counts as its fallback (zero rows), and the steps after it still run. The
 * failed steps are listed in the run's summary (`failedSteps`), which marks the job run as failed
 * (src/lib/job-runs.ts): a failure is never silent, and never blocks the rest of the retention.
 */
export type StepReporter = (name: string) => (e: unknown) => void

export function createStepRunner(report: StepReporter) {
  const failedSteps: string[] = []
  async function step<T>(name: string, run: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await run()
    } catch (e) {
      if (!failedSteps.includes(name)) failedSteps.push(name)
      report(`cleanup.${name}`)(e)
      return fallback
    }
  }
  return { step, failedSteps }
}

/** The steps a job's result says failed, if it says any. */
export function failedStepsOf(result: unknown): string[] {
  if (!result || typeof result !== "object" || !("failedSteps" in result)) return []
  const steps = (result as { failedSteps: unknown }).failedSteps
  return Array.isArray(steps) ? steps.filter((s): s is string => typeof s === "string") : []
}

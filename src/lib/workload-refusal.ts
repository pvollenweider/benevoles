// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { WorkloadVerdict } from "./workload-guard"
import type { WorkloadFinding } from "./workload-policy"
import { findingPolicy, type WorkloadFact } from "./workload-view"

/**
 * Why the protection of breaks and workload (#1171) refused a volunteer's change, as data sent next
 * to the French sentence (#648): the page says it with `workloadRefusalText`.
 */
export type WorkloadRefusal =
  | { code: "workload"; reason: "incomplete" | "birthdate" | "private" }
  | { code: "workload"; reason: "findings"; facts: WorkloadFact[] }

/** A finding with only what its sentence says: never which shifts, nor hours it does not name (AUTHZ-01). */
export function spokenFinding(f: WorkloadFinding): WorkloadFinding {
  const hours = f.rule === "daily" || f.rule === "event" ? { start: null, end: null } : f.rule === "offday" ? { start: null } : {}
  return { ...f, ...hours, ...(f.rule === "event" ? { serviceDay: null } : {}), shiftIds: [] }
}

export const workloadRefusalOf = (verdict: Exclude<WorkloadVerdict, { ok: true }>): WorkloadRefusal =>
  verdict.reason === "findings"
    ? { code: "workload", reason: "findings", facts: verdict.findings.map((f) => ({ kind: "finding", finding: spokenFinding(f), policy: findingPolicy(verdict.policy) })) }
    : { code: "workload", reason: verdict.reason }

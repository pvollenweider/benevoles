// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { workloadMessage, type WorkloadWarning } from "../workload"
import { workloadFindingMessage, WORKLOAD_POLICY_INCOMPLETE, type FindingPolicy, type WorkloadFinding } from "../workload-policy"
import { workloadFactText } from "../workload-texts"

// What a volunteer reads about breaks and workload (#648) is what the organiser reads.
const t = textsOf("workload")

describe("workloadFactText", () => {
  it("reads as the organiser's sentence for every rule, limit and duration", () => {
    const base = { timeZone: "Europe/Zurich" }
    const offDay = { apply: true, windowDays: 7 } as unknown as FindingPolicy["offDay"]
    const meal = { apply: true } as unknown as FindingPolicy["meal"]
    const policies: FindingPolicy[] = [base, { ...base, offDay }, { ...base, meal, maxIdleGapMinutes: 120 }, { ...base, meal }, { ...base, maxIdleGapMinutes: 60 }]
    const rules: WorkloadFinding["rule"][] = ["continuous", "idle", "places", "travel", "meal", "rest", "daily", "event", "offday"]
    const start = Date.parse("2031-07-05T06:00:00Z")
    let cases = 0
    for (const policy of policies) for (const rule of rules) for (const scope of [undefined, "minor", "personal"] as const)
      for (const minutes of [0, 1, 2, 45, 60, 605]) for (const limit of [1, 2, 30, 180]) for (const end of [null, Date.parse("2031-07-12T22:30:00Z")])
        for (const places of [undefined, ["Salle {A} <b>", "L'entrée"] as [string, string]]) {
          // A rest-day finding always ends, and spans two service days at least.
          if (rule === "offday" && end === null) continue
          const finding: WorkloadFinding = { rule, serviceDay: "2031-07-05", start, end, minutes, limit, shiftIds: [], places, scope }
          cases++
          const said = workloadFactText({ kind: "finding", finding, policy }, t)
          if (said !== workloadFindingMessage(finding, policy)) expect(said, JSON.stringify(finding)).toBe(workloadFindingMessage(finding, policy))
        }
    expect(cases).toBe(12240)
  })

  it("reads as the organiser's warning without protection, and when the protection is incomplete", () => {
    const warnings: WorkloadWarning[] = [
      { kind: "daily", day: "2026-07-04", minutes: 545, shiftIds: [] },
      { kind: "continuous", day: "2026-07-04", minutes: 420, startTime: "08:00", endTime: "15:30", shiftIds: [] },
      { kind: "continuous", day: "2026-07-04", minutes: 420, startTime: "20:15", endTime: "27:15", shiftIds: [] },
    ]
    for (const warning of warnings) expect(workloadFactText({ kind: "warning", warning }, t)).toBe(workloadMessage(warning))
    expect(workloadFactText({ kind: "incomplete" }, t)).toBe(WORKLOAD_POLICY_INCOMPLETE)
  })
})

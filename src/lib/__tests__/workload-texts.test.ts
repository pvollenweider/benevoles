// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import type { FindingPolicy, WorkloadFinding } from "../workload-policy"
import { workloadFactText } from "../workload-texts"

// What a volunteer reads about breaks and workload (#648) is what the organiser reads, but for the person's own limits.
const t = textsOf("workload")

describe("workloadFactText", () => {
  it("says the same to the person and to the organiser for every rule, limit and duration of the event", () => {
    const base = { timeZone: "Europe/Zurich" }
    const offDay = { apply: true, windowDays: 7 } as unknown as FindingPolicy["offDay"]
    const meal = { apply: true } as unknown as FindingPolicy["meal"]
    const policies: FindingPolicy[] = [base, { ...base, offDay }, { ...base, meal, maxIdleGapMinutes: 120 }, { ...base, meal }, { ...base, maxIdleGapMinutes: 60 }]
    const rules: WorkloadFinding["rule"][] = ["continuous", "idle", "places", "travel", "meal", "rest", "daily", "event", "offday"]
    const start = Date.parse("2031-07-05T06:00:00Z")
    let cases = 0
    for (const policy of policies) for (const rule of rules) for (const scope of [undefined, "minor"] as const)
      for (const minutes of [0, 1, 2, 45, 60, 605]) for (const limit of [1, 2, 30, 180]) for (const end of [null, Date.parse("2031-07-12T22:30:00Z")])
        for (const places of [undefined, ["Salle {A} <b>", "L'entrée"] as [string, string]]) {
          // A rest-day finding always ends, and spans two service days at least.
          if (rule === "offday" && end === null) continue
          const finding: WorkloadFinding = { rule, serviceDay: "2031-07-05", start, end, minutes, limit, shiftIds: [], places, scope }
          cases++
          const fact = { kind: "finding", finding, policy } as const
          const said = workloadFactText(fact, t)
          expect(said).toMatch(/\S\.$/)
          if (said !== workloadFactText(fact, t, "organiser")) expect(said, JSON.stringify(finding)).toBe(workloadFactText(fact, t, "organiser"))
        }
    expect(cases).toBe(8160)
  })

  it("speaks to the person about their own limits, where the organiser reads about them", () => {
    const policy = { timeZone: "Europe/Zurich" }
    const said = (rule: WorkloadFinding["rule"], reader?: "organiser") => workloadFactText({ kind: "finding", policy, finding: { rule, serviceDay: "2031-07-05", start: Date.parse("2031-07-05T06:00:00Z"), end: Date.parse("2031-07-05T14:00:00Z"), minutes: 480, limit: 360, shiftIds: [], scope: "personal" } }, t, reader)
    expect(said("daily")).toMatch(/ Ta limite personnelle est de 6 h par journée de service\.$/)
    expect(said("event")).toMatch(/ Ta limite personnelle est de 6 h\.$/)
    expect(said("continuous")).toMatch(/ Ta limite personnelle est de 6 h\.$/)
    expect(said("rest")).toMatch(/ Ton repos minimum personnel est de 6 h\.$/)
    expect(said("daily", "organiser")).toMatch(/ La limite personnelle de cette personne est de 6 h par journée de service\.$/)
    expect(said("event", "organiser")).toMatch(/ La limite personnelle de cette personne est de 6 h\.$/)
    expect(said("rest", "organiser")).toMatch(/ Le repos minimum personnel de cette personne est de 6 h\.$/)
  })

  it("says a warning without protection, and an incomplete protection", () => {
    const warning = { kind: "continuous", day: "2026-07-04", minutes: 420, startTime: "20:15", endTime: "27:15", shiftIds: [] } as const
    expect(workloadFactText({ kind: "warning", warning: { ...warning, shiftIds: [] } }, t)).toBe("Samedi 4 juillet : 7 h d'affilée, de 20 h 15 à 3 h 15, sans pause d'au moins 30 minutes.")
    expect(workloadFactText({ kind: "incomplete" }, t)).toMatch(/^La protection des pauses et de la charge de cet événement est incomplète : /)
  })
})

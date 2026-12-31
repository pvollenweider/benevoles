// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { judgeDutyChange } from "../workload-guard"
import { activePolicy, buildPolicy, type DutyShift, type WorkloadFinding } from "../workload-policy"
import { findingSentence, frenchWorkload, workloadRefusalBody } from "../workload-answer"
import { workloadRefusalOf } from "../workload-refusal"
import { spokenFinding } from "../workload-view"
import { workloadRefusalText } from "../workload-texts"

// #648: a workload refusal goes out as a French sentence and as data; the page says the same sentence.
const t = textsOf("workload")
const LEAD = { signup: "Avec ces créneaux, ton programme serait trop chargé ou manquerait de pauses.", offer: "Avec ce créneau, ton programme serait trop chargé ou manquerait de pauses." }
const policy = activePolicy(buildPolicy({ serviceDayStart: "08:00", maxContinuousMinutes: 360, minBreakMinutes: 30, maxDailyMinutes: 600, maxEventMinutes: 2400, minRestMinutes: 600, maxIdleGapMinutes: 120 }, "Europe/Zurich"), { startDate: "2031-07-01", endDate: "2031-07-10" })
const s = (id: string, date: string, startTime: string, endTime: string): DutyShift => ({ id, date, startTime, endTime })
const refused = (...add: DutyShift[]) => {
  const verdict = judgeDutyChange({ kind: "on", policy }, [], { add })
  if (verdict.ok) throw new Error("expected a refusal")
  return verdict
}
const evening = s("a", "2031-07-04", "14:00", "20:00"), night = s("b", "2031-07-05", "01:00", "03:00")

describe("workloadRefusalText", () => {
  it.each([
    ["one limit", refused(evening, night)],
    ["two limits or more", refused(evening, night, s("c", "2031-07-06", "08:00", "20:00"))],
    ["one more limit", refused(s("c", "2031-07-06", "08:00", "20:00"))],
    ["incomplete", { ok: false, reason: "incomplete" } as const],
    ["birth date", { ok: false, reason: "birthdate" } as const],
  ])("%s: the server's sentence, word for word", (_, verdict) => {
    for (const what of ["signup", "offer"] as const) expect(workloadRefusalText(workloadRefusalOf(verdict), what, t)).toBe(workloadRefusalBody(verdict, LEAD[what]).error)
  })

  it("names no detail without proof of the address, and leaves an unknown reason to the server's sentence", () => {
    expect(workloadRefusalText({ code: "workload", reason: "private" }, "signup", t)).toBe(frenchWorkload("refusal.private"))
    expect(workloadRefusalText({ code: "workload", reason: "later" } as never, "signup", t)).toBeNull()
    expect(workloadRefusalText({ code: "workload", reason: "findings", facts: [] }, "signup", t)).toBeNull()
  })
})

describe("spokenFinding", () => {
  const finding = (rule: WorkloadFinding["rule"]): WorkloadFinding => ({ rule, serviceDay: "2031-07-04", start: Date.parse("2031-07-04T06:00:00Z"), end: Date.parse("2031-07-06T06:00:00Z"), minutes: 700, limit: 600, shiftIds: ["held"] })

  it("keeps what the sentence says", () => {
    for (const rule of ["continuous", "idle", "travel", "places", "meal", "rest", "daily", "event", "offday"] as const) expect(findingSentence(spokenFinding(finding(rule)), policy)).toBe(findingSentence(finding(rule), policy))
  })

  it("sends neither the shifts nor the hours the sentence leaves out", () => {
    expect(spokenFinding(finding("daily"))).toMatchObject({ start: null, end: null, shiftIds: [] })
    expect(spokenFinding(finding("event"))).toMatchObject({ serviceDay: null, start: null, end: null, shiftIds: [] })
  })
})

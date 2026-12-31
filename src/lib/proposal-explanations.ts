// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { unionMinutes, type ExclusionCode, type Model } from "./proposal-eligibility"
import type { ProposalTexts } from "./proposal-config"
import { personStats } from "./proposal-objectives"
import { certificates, outcomeOf, type Certificate, type ProposalOutcome } from "./proposal-proofs"
import type { SolveOutcome } from "./proposal-solver"
import { fmtDuration } from "./signup-recap"
import type { WorkloadRule } from "./workload-policy"
import { compareCodeUnits } from "./sort-order"

/** A duration that never breaks between the number and its unit (« 12 h »). */
const dur = (minutes: number) => fmtDuration(minutes).replace(/ /g, " ")

/**
 * The assignment proposal (#1172): why each person got each seat, why a seat stayed empty, and
 * each person's target against what is planned, as structured, versioned reasons (stored with the
 * run) and the sentences built from them on display. Pure. The words never claim a unique
 * or optimal choice: a seat is « retenue selon les critères de la proposition ». Nothing here
 * names the reason behind a person's own limits.
 */

export const REPORT_VERSION = 1

export type AssignmentReason = {
  shiftId: string
  volunteerId: string
  /** The goal the seat served: a critical minimum (or the reserve), or a remaining need. */
  seat: "reserve" | "critical" | "need"
  plannedMinutes: number
  targetMinutes: number
  /** Another category than the person's missions of the service day before (rotation). */
  otherCategoryThanDayBefore: boolean
  preferred: boolean
  avoided: boolean
}

export type DynamicBlock = "overlap" | "role_limit" | "workload" | "addable"

export type GapReport = {
  shiftId: string
  missing: number
  missingCritical: number
  reserveMissing: number
  eligible: number
  /** Selected people who can never take it, by first reason. */
  excluded: Partial<Record<ExclusionCode, number>>
  /** Eligible people not on it, by what blocks them in this proposal (`addable`: nothing, the search stopped first). */
  blocked: Partial<Record<DynamicBlock, number>>
  /** The workload rules behind `blocked.workload`, counted per person (a person may break several). */
  workloadRules: Partial<Record<WorkloadRule, number>>
  /** A certificate shows the seat cannot be filled on this scope. */
  proven: boolean
}

export type PersonReport = {
  volunteerId: string
  targetMinutes: number
  plannedMinutes: number
  generatedMinutes: number
  generated: number
  /** Planned minus target, in minutes (negative: below target). */
  gapMinutes: number
  categories: { category: string; days: number }[]
  nightAddOns: number
}

export type ProposalReport = {
  version: typeof REPORT_VERSION
  outcome: ProposalOutcome
  execution: SolveOutcome["execution"]
  stopReason: SolveOutcome["stopReason"]
  certificates: Certificate[]
  assignments: AssignmentReason[]
  gaps: GapReport[]
  people: PersonReport[]
  coverage: { seats: number; filled: number; criticalSeats: number; criticalFilled: number; reserveSeats: number; reserveFilled: number }
  /**
   * Set (true) when no other assignment can cover as many seats: every statically eligible pair of the
   * scope is used, so any other valid set is a strict subset and covers fewer seats (Codex
   * 2026-10-31). Absent otherwise, and on runs stored before it existed. Dropped when a person is
   * scrubbed from the run.
   */
  onlyOne?: true
}

/** The report of a search's result on its model (the model's eligibility computed). */
export function buildReport(model: Model, result: Pick<SolveOutcome, "assignments" | "score" | "execution" | "stopReason">): ProposalReport {
  const genOf = new Map<string, string[]>(model.people.map((p) => [p.id, []]))
  const onShift = new Map<string, string[]>(model.open.map((s) => [s.id, []]))
  for (const a of result.assignments) {
    genOf.get(a.volunteerId)?.push(a.shiftId)
    onShift.get(a.shiftId)?.push(a.volunteerId)
  }
  const certs = certificates(model)
  const provenShift = new Set(certs.flatMap((c) => (c.kind === "shift" ? [c.shiftId] : c.shiftIds)))

  // Seats per shift in time order: the first ones serve the reserve and the minimum.
  const assignments: AssignmentReason[] = []
  const prevDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  for (const s of model.open) {
    const people = [...onShift.get(s.id)!].sort(compareCodeUnits)
    people.forEach((volunteerId, i) => {
      const p = model.personById.get(volunteerId)!
      const all = [...p.fixedShiftIds, ...genOf.get(volunteerId)!]
      const before = prevDay(model.serviceDay.get(s.id)!)
      const yesterday = all.filter((id) => model.serviceDay.get(id) === before).map((id) => model.category.get(id))
      assignments.push({
        shiftId: s.id, volunteerId,
        seat: i < Math.max(0, s.reserve - s.held) ? "reserve" : i < model.critical.get(s.id)! ? "critical" : "need",
        plannedMinutes: unionMinutes(model, all), targetMinutes: p.targetMinutes,
        otherCategoryThanDayBefore: yesterday.length > 0 && !yesterday.includes(model.category.get(s.id)),
        preferred: p.prefer.includes(s.roleName), avoided: p.avoid.includes(s.roleName),
      })
    })
  }

  const gaps: GapReport[] = []
  for (const s of model.open) {
    const got = onShift.get(s.id)!.length
    const free = model.free.get(s.id)!
    if (got >= free) continue
    const excluded: GapReport["excluded"] = {}
    for (const e of model.exclusions.get(s.id)!.values()) excluded[e.code] = (excluded[e.code] ?? 0) + 1
    const blocked: GapReport["blocked"] = {}
    const workloadRules: GapReport["workloadRules"] = {}
    const on = new Set(onShift.get(s.id)!)
    for (const q of model.candidates.get(s.id)!) {
      if (on.has(q)) continue
      const problem = model.scheduleProblem(q, [...genOf.get(q)!, s.id])
      const code: DynamicBlock = problem ? problem.code : "addable"
      blocked[code] = (blocked[code] ?? 0) + 1
      if (problem?.code === "workload") for (const r of problem.rules) workloadRules[r] = (workloadRules[r] ?? 0) + 1
    }
    gaps.push({
      shiftId: s.id, missing: free - got, missingCritical: Math.max(0, model.critical.get(s.id)! - got),
      reserveMissing: Math.max(0, s.reserve - s.held - got), eligible: model.candidates.get(s.id)!.length,
      excluded, blocked, workloadRules, proven: provenShift.has(s.id),
    })
  }

  const people: PersonReport[] = model.people.map((p) => {
    const gen = genOf.get(p.id)!
    const stats = personStats(model, p.id, gen)
    const all = [...p.fixedShiftIds, ...gen]
    return {
      volunteerId: p.id, targetMinutes: p.targetMinutes, plannedMinutes: stats.minutes, generatedMinutes: unionMinutes(model, gen), generated: gen.length,
      gapMinutes: stats.minutes - p.targetMinutes,
      categories: [...stats.categoryDays].map(([category, days]) => ({ category, days })),
      nightAddOns: all.filter((id) => model.shiftById.get(id)?.night).length,
    }
  })

  let seats = 0, criticalSeats = 0, reserveSeats = 0, filled = 0, criticalFilled = 0, reserveFilled = 0
  for (const s of model.open) {
    const got = onShift.get(s.id)!.length
    const free = model.free.get(s.id)!
    const crit = model.critical.get(s.id)!
    const reserve = Math.max(0, s.reserve - s.held)
    seats += free; criticalSeats += crit; reserveSeats += reserve
    filled += Math.min(got, free); criticalFilled += Math.min(got, crit); reserveFilled += Math.min(got, reserve)
  }

  const eligiblePairs = model.open.reduce((n, s) => n + model.candidates.get(s.id)!.length, 0)
  const onlyOne = result.execution === "finished" && model.ready() && assignments.length === eligiblePairs
  return {
    version: REPORT_VERSION, outcome: outcomeOf(result.score, certs), execution: result.execution, stopReason: result.stopReason,
    certificates: certs, assignments, gaps, people,
    coverage: { seats, filled, criticalSeats, criticalFilled, reserveSeats, reserveFilled },
    ...(onlyOne ? { onlyOne: true as const } : {}),
  }
}

// ── Words ─────────────────────────────────────────────────────────────────────────────────────

/** The state shown to the organiser: the execution first (an interruption), then the outcome. */
export function stateLabel(t: ProposalTexts, r: Pick<ProposalReport, "outcome" | "execution">): string {
  return t(`words.state.${r.execution === "interrupted" ? "interrupted" : r.outcome}`)
}

/** One sentence about the state, never a claim of optimality. */
export function stateSentence(t: ProposalTexts, r: Pick<ProposalReport, "outcome" | "execution" | "stopReason">): string {
  if (r.execution === "interrupted") return t(r.stopReason === "cancelled" ? "words.about.cancelled" : "words.about.timeUp")
  return t(`words.about.${r.outcome}`)
}




/** « Disponible sur tout le créneau. Charge prévue : 24 h pour un objectif de 30 h. Autre catégorie que la veille. » */
export function assignmentSentence(t: ProposalTexts, r: AssignmentReason): string {
  const planned = dur(r.plannedMinutes)
  return [
    t("words.why.available"),
    ...(r.seat === "need" ? [] : [t(`words.why.${r.seat}`)]),
    r.targetMinutes > 0 ? t("words.why.target", { planned, target: dur(r.targetMinutes) }) : t("words.why.noTarget", { planned }),
    ...(r.otherCategoryThanDayBefore ? [t("words.why.otherCategory")] : []),
    ...(r.preferred ? [t("words.why.preferred")] : []),
    ...(r.avoided ? [t("words.why.avoided")] : []),
  ].join(" ")
}

/**
 * Why a seat is empty, in one or two plain sentences (coordinator review 2026-10-31): how many places
 * are empty, then why. The shift's minimum is named only when it is below its places (otherwise every
 * empty place is « du minimum » and saying so adds nothing); the proof is said only when the reason
 * given does not already explain it.
 */
export function gapSentence(t: ProposalTexts, g: GapReport): string {
  const minimum = g.missingCritical > 0 && g.missingCritical < g.missing
  const which = minimum && g.reserveMissing > 0 ? "both" : minimum ? "min" : g.reserveMissing > 0 ? "reserve" : "plain"
  const parts = [t(`words.gap.places.${which}`, { count: g.missing, critical: g.missingCritical, reserve: g.reserveMissing })]
  let explained = false
  if (g.eligible === 0 && (g.excluded.no_answer ?? 0) + (g.excluded.availability_unknown ?? 0) + (g.excluded.availability_partial ?? 0) + (g.excluded.availability_outside ?? 0) === Object.values(g.excluded).reduce((n, v) => n + (v ?? 0), 0)) {
    parts.push(t("words.gap.nobody"))
    explained = true
  } else {
    const excluded = (Object.entries(g.excluded) as [ExclusionCode, number][]).filter(([, n]) => n > 0)
    if (excluded.length > 0) parts.push(t("words.gap.excluded", { list: excluded.map(([code, n]) => t(`words.gap.people.${code}`, { count: n })).join(", ") }))
    const blocked = g.blocked
    const words: string[] = []
    if (blocked.overlap) words.push(t("words.gap.overlap", { count: blocked.overlap }))
    if (blocked.role_limit) words.push(t("words.gap.role_limit", { count: blocked.role_limit }))
    if (blocked.workload) {
      const rules = (Object.entries(g.workloadRules) as [WorkloadRule, number][]).sort((a, b) => b[1] - a[1]).map(([r]) => t(`words.gap.rules.${r}`))
      words.push(t("words.gap.workload", { count: blocked.workload, rules: rules.join(", ") }))
    }
    if (words.length > 0) parts.push(t("words.gap.blocked", { count: g.eligible, list: words.join(", ") }))
    if (blocked.addable) parts.push(t("words.gap.addable"))
  }
  if (g.proven && !explained) parts.push(t("words.gap.proven"))
  return parts.join(" ")
}

/** The person's line: target, planned and the gap, in words. */
export function personSentence(t: ProposalTexts, p: PersonReport): string {
  const planned = dur(p.plannedMinutes)
  if (p.targetMinutes === 0) return t("words.person.noTarget", { planned })
  const values = { planned, target: dur(p.targetMinutes) }
  if (p.gapMinutes === 0) return t("words.person.reached", values)
  return t(p.gapMinutes < 0 ? "words.person.under" : "words.person.over", { ...values, gap: dur(Math.abs(p.gapMinutes)) })
}

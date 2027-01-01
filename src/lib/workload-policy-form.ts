// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The organiser's form of the workload protection (#1171): durations typed as hours and minutes,
 * read back into the policy's minutes, and the plain-language summary shown before saving. Pure.
 * Empty stays empty: a missing value is « à compléter », never « sans limite » nor zero, except an
 * empty « heures » next to typed minutes (« 0 h 30 »).
 */
import { insideSentence } from "@/i18n/current"
import { clockText } from "@/i18n/clock"
import { problemText, type ProtectionTexts } from "./workload-policy-texts"
import { fmtDay, fmtDuration } from "./signup-recap"
import {
  checkPolicyValues, EXISTING_WARNING_SUGGESTIONS, horizonDays, WRITE_SECTIONS, WORKLOAD_BENCHMARKS, WORKLOAD_LIMIT_FIELDS,
  MEAL_WINDOWS_MAX, PERSONAL_FIELDS, STRICTER_FIELDS, type EventHorizon, type MealRule, type MinorsRule, type PersonalField, type PersonalLimits, type StricterField, type TravelRule, type PolicyProblem, type WorkloadBenchmark, type WorkloadLimitsV1, type WorkloadPolicyValues,
} from "./workload-policy"
import { compareCodeUnits } from "./sort-order"

type LimitField = keyof WorkloadLimitsV1

/** One duration as typed. */
export type DurationInput = { hours: string; minutes: string }

/**
 * The days-off answer as typed: no choice yet (a policy saved before lot 2, or a new one), apply,
 * or do not apply. The two numbers are kept when « do not apply » is picked, so that coming back
 * restores them; they are sent only with « apply ».
 */
export type OffDayInput = { apply: "" | "yes" | "no"; minOffDays: string; windowDays: string }

/**
 * The meal answer as typed (#1171, lot 2): no choice yet, apply, or do not apply; what was typed is
 * kept under « do not apply » and sent only with « apply ». `days`: every day, or the dates ticked.
 */
export type MealInput = { apply: "" | "yes" | "no"; minutes: string; windows: MealWindowInput[]; days: "all" | "some"; dates: string[] }

/** One window as typed; `key` keeps its row stable when another one is removed (never sent). */
export type MealWindowInput = { key: string; start: string; end: string }

let windowKeys = 0
const windowRow = (start = "", end = ""): MealWindowInput => ({ key: `w${++windowKeys}`, start, end })

/** The travel answer as typed (#1171, lot 2); the margin is kept under « do not apply ». */
export type TravelInput = { apply: "" | "yes" | "no"; minutes: string }

/** The minors answer as typed (#1171, lot 2): four durations, kept under « do not apply ». */
export type MinorsInput = { apply: "" | "yes" | "no" } & Record<StricterField, DurationInput>

/** The whole form as typed. */
export type PolicyFormState = { serviceDayStart: string; offDay: OffDayInput; meal: MealInput; travel: TravelInput; minors: MinorsInput } & Record<LimitField, DurationInput>

const EMPTY_OFF_DAY: OffDayInput = { apply: "", minOffDays: "", windowDays: "" }
const emptyMeal = (): MealInput => ({ apply: "", minutes: "", windows: [windowRow()], days: "all", dates: [] })

const EMPTY: DurationInput = { hours: "", minutes: "" }

/** The line under the margin about shifts without a place (event card), or null at 0. */
export function shiftsWithoutPlaceText(t: ProtectionTexts, count: number, activePlaces: number): string | null {
  if (activePlaces === 0) return t("notes.noPlaces")
  return count === 0 ? null : t("notes.withoutPlace", { count })
}

/** The line under the minors' values about people without a birth date (event card), or null at 0. */
export function peopleWithoutBirthDateText(t: ProtectionTexts, count: number): string | null {
  return count === 0 ? null : t("notes.withoutBirthDate", { count })
}

export function emptyPolicyForm(): PolicyFormState {
  return { serviceDayStart: "", offDay: { ...EMPTY_OFF_DAY }, meal: emptyMeal(), travel: { apply: "", minutes: "" }, minors: minorsInputFrom(undefined), ...Object.fromEntries(WORKLOAD_LIMIT_FIELDS.map((f) => [f.key, { ...EMPTY }])) } as PolicyFormState
}

function offDayInputFrom(values: WorkloadPolicyValues): OffDayInput {
  if (!values.offDay) return { ...EMPTY_OFF_DAY }
  if (!values.offDay.apply) return { apply: "no", minOffDays: "", windowDays: "" }
  return { apply: "yes", minOffDays: String(values.offDay.minOffDays), windowDays: String(values.offDay.windowDays) }
}

function mealInputFrom(rule: MealRule | undefined): MealInput {
  if (!rule) return emptyMeal()
  if (!rule.apply) return { ...emptyMeal(), apply: "no" }
  return { apply: "yes", minutes: String(rule.minutes), windows: rule.windows.map((w) => windowRow(w.start, w.end)), days: rule.days === "all" ? "all" : "some", dates: rule.days === "all" ? [] : [...rule.days] }
}

function minorsInputFrom(rule: MinorsRule | undefined): MinorsInput {
  const durations = Object.fromEntries(STRICTER_FIELDS.map((f) => [f, rule?.apply ? toInput(rule[f]) : { ...EMPTY }])) as Record<StricterField, DurationInput>
  return { apply: !rule ? "" : rule.apply ? "yes" : "no", ...durations }
}

function travelInputFrom(rule: TravelRule | undefined): TravelInput {
  if (!rule) return { apply: "", minutes: "" }
  return rule.apply ? { apply: "yes", minutes: String(rule.minutes) } : { apply: "no", minutes: "" }
}

const toInput = (minutes: number): DurationInput => ({ hours: String(Math.floor(minutes / 60)), minutes: String(minutes % 60) })

/** The form filled from stored values, or empty. */
export function policyFormFrom(values: WorkloadPolicyValues | null | undefined): PolicyFormState {
  if (!values) return emptyPolicyForm()
  return { serviceDayStart: values.serviceDayStart, offDay: offDayInputFrom(values), meal: mealInputFrom(values.meal), travel: travelInputFrom(values.travel), minors: minorsInputFrom(values.minors), ...Object.fromEntries(WORKLOAD_LIMIT_FIELDS.map((f) => [f.key, toInput(values[f.key])])) } as PolicyFormState
}

/** The existing #465 warning settings filled in, the other fields left as they were. */
export function withWarningSuggestions(form: PolicyFormState): PolicyFormState {
  const next = { ...form }
  for (const [key, minutes] of Object.entries(EXISTING_WARNING_SUGGESTIONS) as [LimitField, number][]) next[key] = toInput(minutes)
  return next
}

/** A benchmark's values filled in, the other fields left as they were. */
export function withBenchmark(form: PolicyFormState, b: WorkloadBenchmark): PolicyFormState {
  const next = { ...form }
  for (const [key, minutes] of Object.entries(b.limits ?? {}) as [LimitField, number][]) next[key] = toInput(minutes)
  if (b.offDay) next.offDay = b.offDay.apply ? { apply: "yes", minOffDays: String(b.offDay.minOffDays), windowDays: String(b.offDay.windowDays) } : { ...form.offDay, apply: "no" }
  if (b.meal) next.meal = mealInputFrom(b.meal)
  if (b.travel) next.travel = travelInputFrom(b.travel)
  if (b.minors) next.minors = minorsInputFrom(b.minors)
  return next
}

/** A meal window added (at most MEAL_WINDOWS_MAX), or removed. */
export function withMealWindow(meal: MealInput, change: { add: true } | { remove: number }): MealInput {
  if ("add" in change) return meal.windows.length >= MEAL_WINDOWS_MAX ? meal : { ...meal, windows: [...meal.windows, windowRow()] }
  return meal.windows.length <= 1 ? meal : { ...meal, windows: meal.windows.filter((_, i) => i !== change.remove) }
}

/** The event's days to tick for « Certains jours ». */
export function mealDayOptions(horizon: EventHorizon): { date: string; label: string }[] {
  const out: { date: string; label: string }[] = []
  for (let i = 0; i < Math.min(horizonDays(horizon), 62); i++) {
    const date = new Date(Date.parse(`${horizon.firstDay}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)
    out.push({ date, label: insideSentence(fmtDay(date)) })
  }
  return out
}

/** The fields a benchmark fills (their error is cleared once filled). */
export function benchmarkFields(b: WorkloadBenchmark): string[] {
  return [...Object.keys(b.limits ?? {}), ...(b.offDay ? ["offDay", "offDayMinOffDays", "offDayWindowDays"] : []), ...(b.meal ? ["meal", "mealMinutes", "mealWindows", "mealDays"] : []), ...(b.travel ? ["travel", "travelMinutes"] : []), ...(b.minors ? ["minors", ...STRICTER_FIELDS.map((f) => `minors${f.charAt(0).toUpperCase()}${f.slice(1)}`)] : [])]
}

/** What the announcement says after a benchmark was used. */
export function benchmarkAnnouncement(t: ProtectionTexts, b: WorkloadBenchmark): string {
  const parts = WORKLOAD_LIMIT_FIELDS.filter((f) => b.limits && f.key in b.limits).map((f) => t("filled.limit", { field: lowerFirstLabel(t(`labels.${f.key}`)), duration: fmtDuration(b.limits![f.key]!) }))
  if (b.offDay?.apply) parts.push(t("filled.offDay", { days: b.offDay.minOffDays, window: b.offDay.windowDays }))
  if (b.minors?.apply) parts.push(t("filled.minors", { daily: fmtDuration(b.minors.maxDailyMinutes), breakTime: fmtDuration(b.minors.minBreakMinutes), continuous: fmtDuration(b.minors.maxContinuousMinutes), rest: fmtDuration(b.minors.minRestMinutes) }))
  if (b.travel?.apply) parts.push(t("filled.travel", { duration: fmtDuration(b.travel.minutes) }))
  if (b.meal?.apply) {
    const windows = b.meal.windows.map((w) => t("filled.window", { from: clock(w.start), to: clock(w.end) })).join(t("filled.thenWindow"))
    parts.push(t("filled.meal", { duration: fmtDuration(b.meal.minutes), windows, days: b.meal.days === "all" ? "all" : "some" }))
  }
  return t("filled.all", { fields: parts.join(", ") })
}

const lowerFirstLabel = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

export { WORKLOAD_BENCHMARKS }

/** The labels of the suggested fields, for the announcement after filling them. */
export const SUGGESTED_FIELDS = WORKLOAD_LIMIT_FIELDS.filter((f) => f.key in EXISTING_WARNING_SUGGESTIONS).map((f) => f.key)

/** Minutes of a typed duration: undefined while empty, NaN when not whole numbers. */
export function durationMinutes(d: DurationInput): number | undefined {
  const h = d.hours.trim(), m = d.minutes.trim()
  if (h === "" && m === "") return undefined
  if ((h !== "" && !/^\d{1,4}$/.test(h)) || (m !== "" && !/^\d{1,2}$/.test(m))) return Number.NaN
  const minutes = m === "" ? 0 : Number(m)
  if (minutes > 59) return Number.NaN
  return (h === "" ? 0 : Number(h)) * 60 + minutes
}

/** The values to send: what was typed, as the policy's minutes (unchecked; the server decides). */
export function policyValuesFromForm(form: PolicyFormState): Record<string, unknown> {
  const out: Record<string, unknown> = { serviceDayStart: form.serviceDayStart.trim() }
  for (const f of WORKLOAD_LIMIT_FIELDS) {
    const n = durationMinutes(form[f.key])
    out[f.key] = n === undefined ? undefined : Number.isNaN(n) ? "invalide" : n
  }
  const o = form.offDay
  if (o.apply === "no") out.offDay = { apply: false }
  else if (o.apply === "yes") out.offDay = { apply: true, minOffDays: wholeNumber(o.minOffDays), windowDays: wholeNumber(o.windowDays) }
  const mi = form.minors
  if (mi.apply === "no") out.minors = { apply: false }
  else if (mi.apply === "yes") {
    out.minors = { apply: true, ...Object.fromEntries(STRICTER_FIELDS.map((f) => { const n = durationMinutes(mi[f]); return [f, n === undefined ? undefined : Number.isNaN(n) ? "invalide" : n] })) }
  }
  const t = form.travel
  if (t.apply === "no") out.travel = { apply: false }
  else if (t.apply === "yes") out.travel = { apply: true, minutes: wholeNumber(t.minutes) }
  const m = form.meal
  if (m.apply === "no") out.meal = { apply: false }
  else if (m.apply === "yes") {
    out.meal = {
      apply: true,
      minutes: wholeNumber(m.minutes),
      windows: m.windows.map((w) => ({ start: w.start.trim(), end: w.end.trim() })),
      days: m.days === "all" ? "all" : [...m.dates].sort(compareCodeUnits),
    }
  }
  return out
}

/** A typed whole number: undefined while empty, "invalide" when not digits. */
function wholeNumber(v: string): number | string | undefined {
  const t = v.trim()
  if (t === "") return undefined
  return /^\d{1,3}$/.test(t) ? Number(t) : "invalide"
}

/** The form checked as the server will: complete values, or the problem of each field. */
export function checkPolicyForm(form: PolicyFormState): { ok: true; values: WorkloadPolicyValues } | { ok: false; problems: PolicyProblem[] } {
  const raw = policyValuesFromForm(form)
  const problems: PolicyProblem[] = []
  for (const f of WORKLOAD_LIMIT_FIELDS) {
    if (raw[f.key] === "invalide") problems.push({ field: f.key, say: { key: "digits", label: f.key } })
  }
  const checked = checkPolicyValues(raw, WRITE_SECTIONS)
  if (!checked.ok) problems.push(...checked.problems.filter((p) => !problems.some((q) => q.field === p.field)))
  return problems.length > 0 ? { ok: false, problems } : checked
}

/** The sentence of the first problem of each field, by field. */
export function problemsByField(t: ProtectionTexts, problems: PolicyProblem[]): Map<PolicyProblem["field"], string> {
  const out = new Map<PolicyProblem["field"], string>()
  for (const p of problems) if (!out.has(p.field)) out.set(p.field, problemText(t, p.say))
  return out
}

const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number)
  return clockText(h, m, { spaced: true })
}

/** What will be enforced, in plain words, once every value is valid; empty otherwise. */
export function policySummaryLines(t: ProtectionTexts, values: WorkloadPolicyValues): string[] {
  const d = fmtDuration
  const { offDay, meal, travel, minors } = values
  const mealLine = () => {
    if (!meal?.apply) return t("summaryLines.noMeal")
    const said = { duration: d(meal.minutes), windows: meal.windows.map((w) => t("summaryLines.window", { from: clock(w.start), to: clock(w.end) })).join(", ") }
    return meal.days === "all" ? t("summaryLines.mealEveryDay", said) : t("summaryLines.mealSomeDays", { ...said, count: meal.days.length })
  }
  return [
    t("summaryLines.serviceDay", { hour: clock(values.serviceDayStart) }),
    t("summaryLines.continuous", { duration: d(values.maxContinuousMinutes), breakTime: d(values.minBreakMinutes) }),
    t("summaryLines.totals", { daily: d(values.maxDailyMinutes), event: d(values.maxEventMinutes) }),
    values.minRestMinutes === 0 ? t("summaryLines.noRest") : t("summaryLines.rest", { duration: d(values.minRestMinutes) }),
    values.maxIdleGapMinutes === 0 ? t("summaryLines.noIdle") : t("summaryLines.idle", { duration: d(values.maxIdleGapMinutes) }),
    !offDay?.apply ? t("summaryLines.noOffDay") : t("summaryLines.offDay", { count: offDay.minOffDays, window: offDay.windowDays }),
    mealLine(),
    !travel?.apply ? t("summaryLines.noTravel") : travel.minutes === 0 ? t("summaryLines.travelZero") : t("summaryLines.travel", { duration: d(travel.minutes) }),
    !minors?.apply ? t("summaryLines.noMinors") : t("summaryLines.minors", { daily: d(minors.maxDailyMinutes), breakTime: d(minors.minBreakMinutes), continuous: d(minors.maxContinuousMinutes), rest: d(minors.minRestMinutes) }),
    t("summaryLines.standby"),
    t("summaryLines.refused"),
  ]
}

// ── Personal limits (#1171, lot 2) ──────────────────────────────────────────

/** A person's own limits as typed: five optional durations, empty = same as the event. */
export type PersonalFormState = Record<PersonalField, DurationInput>

export function personalFormFrom(limits: PersonalLimits | null | undefined): PersonalFormState {
  return Object.fromEntries(PERSONAL_FIELDS.map((f) => [f, limits?.[f] !== undefined ? toInput(limits[f]!) : { ...EMPTY }])) as PersonalFormState
}

/** The values to send: typed durations only (unchecked; the server decides), "invalide" when not numbers. */
export function personalValuesFromForm(form: PersonalFormState): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of PERSONAL_FIELDS) {
    const n = durationMinutes(form[f])
    if (n !== undefined) out[f] = Number.isNaN(n) ? "invalide" : n
  }
  return out
}

/**
 * The days-off rule against the event's dates, under the period field (not live): with fewer
 * service days than the period, no complete period fits and the rule would check nothing. Read from
 * the dates when the page was loaded.
 */
export function offDayExample(t: ProtectionTexts, form: PolicyFormState, horizon: EventHorizon): string | null {
  if (form.offDay.apply !== "yes") return null
  const typed = form.offDay.windowDays.trim()
  if (!/^\d{1,3}$/.test(typed)) return null
  const period = Number(typed)
  const days = horizonDays(horizon)
  const said = { days, period, from: insideSentence(fmtDay(horizon.firstDay)), until: insideSentence(fmtDay(horizon.lastDay)) }
  return t(period > days ? "example.tooLong" : "example.checked", said)
}

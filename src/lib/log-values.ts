// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import type { ManualAddNotice } from "./manual-add-notice"
import { scopeRoles, type ScopeFields } from "./question-scope"
import type { ShiftOverrideNeed } from "./shift-override"
import type { WorkloadPolicy } from "./workload-policy"

/**
 * The sentences an event's log keeps as values (#1981). They are stored: always in French, and
 * already in old entries word for word. On the server only.
 */
const say = frenchAnswers("logValues")

/** « Si « Oui » à « Tu manges avec nous ? » », or with several answers « Si « Oui » ou « Peut-être » à … »; an assistant's proposal says it too. */
export function conditionText(showIfValues: string[], parentLabel: string): string {
  return say("condition", { answers: showIfValues.map((answer) => say("answer", { answer })).join(say("or")), question: parentLabel })
}

/** Who a question is asked to: « tous les bénévoles », « Bar, Cuisine », « aucun poste ». */
export function scopeLogText(q: ScopeFields): string {
  const roles = scopeRoles(q)
  return roles === null ? say("scope.everyone") : roles.length === 0 ? say("scope.nobody") : roles.join(", ")
}

/** Whether a manual addition emailed the person, in the organizers' words. */
export const manualAddNoticeLog = (notice: ManualAddNotice): string => say(`notice.${notice.send ? "sent" : notice.reason}`)

/** « complet, 6 sur 5 »: the state confirmed, after the addition. */
export function overrideLogValue(n: Pick<ShiftOverrideNeed, "closed" | "full" | "markedFull" | "occupied" | "capacity">): string {
  const state = n.full ? (n.markedFull ? (n.closed ? "markedClosed" : "marked") : n.closed ? "fullClosed" : "full") : "closed"
  return say(`override.${state}`, { taken: String(n.occupied + 1), places: String(n.capacity) })
}

/** A short, PII-free summary of a policy. */
export function policySummary(p: WorkloadPolicy | null): string {
  if (!p) return say("workload.none")
  const h = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`
  const n = String
  const off = !p.offDay ? "" : p.offDay.apply ? say("workload.daysOff", { days: n(p.offDay.minOffDays), period: n(p.offDay.windowDays) }) : say("workload.noDaysOff")
  // Minors: their values, never anyone's data.
  const minors = !p.minors ? "" : p.minors.apply
    ? say("workload.minors", { daily: h(p.minors.maxDailyMinutes), continuous: h(p.minors.maxContinuousMinutes), pause: n(p.minors.minBreakMinutes), rest: h(p.minors.minRestMinutes) })
    : say("workload.noMinors")
  const travel = !p.travel ? "" : p.travel.apply ? say("workload.travel", { minutes: n(p.travel.minutes) }) : say("workload.noTravel")
  const meal = !p.meal ? "" : p.meal.apply
    ? say("workload.meal", {
        minutes: n(p.meal.minutes), windows: p.meal.windows.map((w) => `${w.start}-${w.end}`).join(", "),
        days: p.meal.days === "all" ? say("workload.everyDay") : say("workload.someDays", { count: n(p.meal.days.length) }),
      })
    : say("workload.noMeal")
  const summary = say("workload.summary", {
    dayStart: p.serviceDayStart, continuous: h(p.maxContinuousMinutes), pause: n(p.minBreakMinutes), daily: h(p.maxDailyMinutes),
    event: h(p.maxEventMinutes), rest: h(p.minRestMinutes), gap: h(p.maxIdleGapMinutes),
  })
  return [summary, off, meal, travel, minors].filter(Boolean).join(", ")
}

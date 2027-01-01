// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { insideSentence } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { fmtDay, fmtDuration } from "./signup-recap"
import { clockOf, WORKLOAD_LIMITS } from "./workload"
import { clockLabel, offDaySpan } from "./workload-policy"
import type { WorkloadRefusal } from "./workload-refusal"
import type { WorkloadFact } from "./workload-view"

/**
 * What the pages say about a workload notice (#465, #1171), from messages/fr/shared/workload.json (#648).
 * The person and the organiser read the same sentences, except about the person's own limits:
 * « Ta limite personnelle » or « La limite personnelle de cette personne ».
 */
export type WorkloadTexts = ReturnType<typeof useTranslations<"workload">>

const inSentence = (day: string) => {
  return insideSentence(fmtDay(day))
}

export function workloadFactText(fact: WorkloadFact, t: WorkloadTexts, reader: "person" | "organiser" = "person"): string {
  if (fact.kind === "incomplete") return t("incomplete")
  if (fact.kind === "warning") {
    const w = fact.warning
    const said = { day: fmtDay(w.day), duration: fmtDuration(w.minutes) }
    return w.kind === "daily" ? t("warning.daily", said)
      : t("warning.continuous", { ...said, start: clockOf(w.startTime), end: clockOf(w.endTime), minutes: String(WORKLOAD_LIMITS.shortBreakMinutes) })
  }

  const { finding: f, policy } = fact
  const at = (ms: number | null) => (ms === null ? "" : clockLabel(ms, policy.timeZone))
  const scope = f.scope === "personal" && reader === "organiser" ? "member" : (f.scope ?? "event")
  const limit = fmtDuration(f.limit)
  const said = { day: f.serviceDay ? inSentence(f.serviceDay) : "", duration: fmtDuration(f.minutes), start: at(f.start), end: at(f.end) }
  const [first, second] = f.places ?? [t("place"), t("otherPlace")]
  switch (f.rule) {
    case "continuous":
      return t("finding.continuous", { ...said, limitSentence: t(`limit.${scope}`, { limit }) })
    case "idle":
      return t("finding.idle", { ...said, limit, meal: policy.meal?.apply && f.limit > (policy.maxIdleGapMinutes ?? f.limit) ? "yes" : "no" })
    case "places":
      return t("finding.places", { ...said, first, second })
    case "travel":
      return t(f.minutes === 0 ? "finding.travelNone" : "finding.travel", { day: said.day, duration: said.duration, firstEnd: said.start, secondStart: said.end, first, second, limit })
    case "meal":
      return t(f.minutes === 0 ? "finding.mealNone" : "finding.meal", { ...said, limit })
    case "rest":
      return t("finding.rest", { ...said, limitSentence: t(`restLimit.${scope}`, { limit }) })
    case "daily":
      return t("finding.daily", { ...said, limitSentence: t(`dailyLimit.${scope}`, { limit }) })
    case "event":
      return t("finding.event", { ...said, limitSentence: t(`limit.${scope}`, { limit }) })
    case "offday": {
      const { from, to, days } = offDaySpan(f, policy.timeZone)
      const window = policy.offDay?.apply ? policy.offDay.windowDays : null
      const ask = window === null ? t("offdayAsk", { count: f.limit }) : t("offdayAskWindow", { count: f.limit, window })
      const span = { from: inSentence(from), to: inSentence(to), ask }
      if (f.minutes === 0) return t("finding.offdayNone", { ...span, days })
      return window === null ? t("finding.offday", { ...span, count: f.minutes }) : t("finding.offdayWindow", { ...span, count: f.minutes, window })
    }
  }
}

/** What refused a sign-up, or the place of an offer; null for a reason this page does not know. */
export function workloadRefusalText(r: WorkloadRefusal, what: "signup" | "offer", t: WorkloadTexts): string | null {
  switch (r.reason) {
    case "incomplete":
      return t("incomplete")
    case "birthdate":
    case "private":
      return t(`refusal.${r.reason}`)
    case "findings": {
      if (r.facts.length === 0) return null
      const said = { lead: t(`refusal.${what}`), first: workloadFactText(r.facts[0], t) }
      return r.facts.length === 1 ? t("refusal.one", said) : t("refusal.several", { ...said, count: r.facts.length - 1 })
    }
    default:
      return r satisfies never, null
  }
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { formatCount as count } from "@/lib/usage-counters"
import type { useTranslations } from "next-intl"

type Texts = ReturnType<typeof useTranslations<"operatorStats">>

/**
 * The self-service sign-up indicators of the super admin statistics (#810): they decide whether
 * the manual validation stays necessary. Pure, Prisma-free; the queries are in
 * src/lib/usage-stats.ts. Counts and durations only, no personal data.
 */

/** The window of the decision indicators: the operator's log keeps a year. */
export const INDICATOR_DAYS = 365
/** A space younger than this is not « never used » yet: its owner may still be preparing. */
export const UNUSED_AFTER_DAYS = 7

export type SignupFacts = {
  requests: number
  spaces: number
  approved: number
  refused: number
  /** Milliseconds from the sign-up to the validation, for the spaces validated in the window. */
  validationDelays: readonly number[]
  pending: number
  unused: number
  held: number
  dropped: number
  suspended: number
}

export type IndicatorRow = { key: string; label: string; value: string }

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** A delay in plain French: « 45 min », « 3 h 20 min », « 2 j 4 h ». */
export function formatDelay(t: Texts, ms: number | null): string {
  if (ms === null) return t("signup.delay.none")
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 60) return t("signup.delay.minutes", { minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 === 0 ? t("signup.delay.hours", { hours }) : t("signup.delay.hoursMinutes", { hours, minutes: minutes % 60 })
  const days = Math.floor(hours / 24)
  return hours % 24 === 0 ? t("signup.delay.days", { days }) : t("signup.delay.daysHours", { days, hours: hours % 24 })
}

export function signupIndicatorRows(t: Texts, f: SignupFacts): IndicatorRow[] {
  return [
    { key: "requests", label: t("signup.rows.requests"), value: count(f.requests) },
    { key: "spaces", label: t("signup.rows.spaces"), value: count(f.spaces) },
    { key: "approved", label: t("signup.rows.approved"), value: count(f.approved) },
    { key: "refused", label: t("signup.rows.refused"), value: count(f.refused) },
    { key: "delay", label: t("signup.rows.delay"), value: formatDelay(t, median(f.validationDelays)) },
    { key: "pending", label: t("signup.rows.pending"), value: count(f.pending) },
    { key: "unused", label: t("signup.rows.unused", { days: UNUSED_AFTER_DAYS }), value: count(f.unused) },
    { key: "held", label: t("signup.rows.held"), value: count(f.held) },
    { key: "dropped", label: t("signup.rows.dropped"), value: count(f.dropped) },
    { key: "suspended", label: t("signup.rows.suspended"), value: count(f.suspended) },
  ]
}

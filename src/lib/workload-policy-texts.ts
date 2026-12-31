// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { toMin } from "./gantt-utils"
import type { ProblemSentence } from "./workload-policy"

/**
 * The words of the breaks and workload protection (#1171): workload-policy.ts decides, these
 * functions say it with workloadProtection.
 */
export type ProtectionTexts = ReturnType<typeof useTranslations<"workloadProtection">>

/** Why a value is refused, in one sentence. */
export function problemText(t: ProtectionTexts, { key, label, who, values }: ProblemSentence): string {
  const field = label && (who ? t(`stricter.${label as "maxDailyMinutes"}`) : t(`labels.${label}`))
  return t(`problems.${key}` as "problems.unknown", { label: field ?? "", ...(who ? { who: t(`stricter.${who}`) } : {}), ...values })
}

/** Examples of the boundary, shown before saving it: which service day typical missions belong to. */
export function serviceDayExamples(t: ProtectionTexts, serviceDayStart: string): string[] {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(serviceDayStart)) return []
  const start = toMin(serviceDayStart)
  const label = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return mm === 0 ? `${h} h` : `${h} h ${String(mm).padStart(2, "0")}` }
  const hour = label(start)
  return start === 0
    ? [t("example.day", { hour }), t("example.midnight")]
    : [t("example.day", { hour }), t("example.night", { night: label(Math.max(0, start - 7 * 60)) }), t("example.rest", { hour })]
}

"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { WORKLOAD_BENCHMARKS, type WorkloadBenchmark } from "@/lib/workload-policy"

/**
 * « Repères et suggestions » (#1171, lot 2): benchmarks from employees' working-time law and a meal
 * suggestion, under the existing suggestion button of the workload protection: closed by default (the
 * card is long), each item with its source and a button, named by what it fills, that fills only its
 * own fields. Never presented as an obligation for volunteers.
 */
export default function WorkloadBenchmarks({ onUse }: { onUse: (b: WorkloadBenchmark) => void }) {
  const t = useTranslations("workloadProtection")
  return (
    <details className="group rounded-xl border border-gray-200 px-3 py-2" data-workload-benchmarks="1">
      <summary className="cursor-pointer list-none min-h-11 sm:min-h-6 flex items-center gap-2 text-sm font-medium text-blue-700 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" fill="currentColor"><path d="M7 4l6 6-6 6z" /></svg>
        {t("benchmarks.title")}
      </summary>
      <p className="mt-2 text-xs text-gray-600">
        {t("benchmarks.hint")}
      </p>
      <ul role="list" className="mt-2 space-y-3">
        {WORKLOAD_BENCHMARKS.map((b) => (
          <li key={b.id} className="text-sm text-gray-800">
            <p>{t(`benchmark.${b.id}.text`)}</p>
            <p className="text-xs text-gray-600">{t("benchmarks.source", { source: t(`benchmark.${b.id}.source`) })}</p>
            <button
              type="button"
              onClick={() => onUse(b)}
              className="mt-1 min-h-11 sm:min-h-6 rounded-xl border border-blue-600 px-3 py-1 text-sm font-medium text-blue-700 hover:bg-blue-50"
            >
              {t(`benchmark.${b.id}.action`)}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { formatCount } from "@/lib/usage-counters"
import { pastEventSummary, pastEventTotals, PAST_EVENT_RETENTION_YEARS, type PastEventObservation, type PastEventRetentionMode } from "@/lib/past-event-retention"

const COLUMNS = ["events", "registrations", "members", "membersOnlyOld", "answers", "invites", "sectorLeaders"] as const satisfies readonly (keyof Omit<PastEventObservation, "organizationId" | "organizationName">)[]

/**
 * #813: per organisation, what the rule « anonymiser les inscriptions 3 ans après la fin d'un
 * événement » would touch today (observation: nothing is changed, the operator reads this before
 * switching the rule on), or still has to anonymise (`PAST_EVENT_RETENTION=enforce`).
 */
export default function PastEventRetentionTable({ rows, mode = "observe" }: { rows: PastEventObservation[]; mode?: PastEventRetentionMode }) {
  const t = useTranslations("operatorStats")
  const totals = pastEventTotals(rows)
  return (
    <section className="space-y-2">
      <h3 id="stats-past-events" className="text-sm font-semibold text-gray-900">{t("past.title", { years: PAST_EVENT_RETENTION_YEARS })}</h3>
      <p id="stats-past-events-intro" className="text-sm text-gray-700">
        {/* The summary says the schedule (or that nothing is changed): not repeated here. */}
        {mode === "enforce"
          ? t("past.on")
          : t("past.observed")}
        {" "}
        {pastEventSummary(t, totals, mode)}
      </p>
      {rows.length > 0 && (
        <div tabIndex={0} role="region" aria-labelledby="stats-past-events" className="bg-white border border-gray-200 rounded-2xl overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <table className="w-full text-sm" aria-describedby="stats-past-events-intro">
            <caption className="sr-only">{mode === "enforce" ? t("past.captionOn") : t("past.captionObserved")}</caption>
            <thead className="bg-gray-50 text-left text-gray-700">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">{t("past.organisation")}</th>
                {COLUMNS.map((c) => <th key={c} scope="col" className="px-4 py-2 font-medium text-right">{t(`past.columns.${c}`, { years: PAST_EVENT_RETENTION_YEARS })}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => (
                <tr key={r.organizationId}>
                  <th scope="row" className="px-4 py-2 text-left font-normal text-gray-900 break-words">{r.organizationName}</th>
                  {COLUMNS.map((c) => <td key={c} className="px-4 py-2 text-right tabular-nums text-gray-900">{formatCount(r[c])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

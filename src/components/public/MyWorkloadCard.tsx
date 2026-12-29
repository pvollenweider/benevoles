"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useTeamName } from "@/components/public/TeamNameContext"
import { workloadFactText } from "@/lib/workload-texts"
import type { WorkloadFact } from "@/lib/workload-view"

/**
 * « Pauses et charge » on the personal page (#1171): the limits of a protected event that this
 * person's own programme no longer respects (after a cancellation or a change of hours, say).
 * Nothing is refused here, so amber, not red; it says what to do. Shown only with findings.
 */
export default function MyWorkloadCard({ facts, contactEmail }: { facts: WorkloadFact[]; contactEmail: string | null }) {
  const team = useTeamName()
  const t = useTranslations("myWorkload")
  const tWorkload = useTranslations("workload")
  if (facts.length === 0) return null
  return (
    <section aria-labelledby="my-workload-title" className="bg-amber-50 border border-amber-300 rounded-2xl p-4 text-sm text-amber-950 space-y-2" data-my-workload="1">
      <h2 id="my-workload-title" className="text-sm font-semibold text-gray-900">{t("title")}</h2>
      <p>{t("intro")}</p>
      <ul role="list" className="list-disc pl-5 space-y-0.5">
        {facts.map((fact, i) => <li key={i}>{workloadFactText(fact, tWorkload)}</li>)}
      </ul>
      <p>
        {contactEmail
          ? t.rich("contact", { team, link: (chunks) => <a href={`mailto:${contactEmail}`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{chunks}</a> })
          : t("talk", { team })}
      </p>
    </section>
  )
}

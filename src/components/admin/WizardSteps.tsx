// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import Link from "next/link"
import { wizardHrefs, WIZARD_STEPS, type WizardStep } from "@/lib/event-wizard"

/**
 * Step indicator of the three-step event creation (#401). Done steps are links; the assistant can
 * be left at any time for the full interface.
 */
export default function WizardSteps({ current, eventId }: { current: WizardStep; eventId: string | null }) {
  const t = useTranslations("eventWizard")
  const hrefs = wizardHrefs(eventId)
  return (
    <nav aria-label={t("label")} className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
      <ol className="flex items-center gap-2 sm:gap-4 flex-wrap text-sm">
        {WIZARD_STEPS.map((s) => {
          const done = s.n < current
          const isCurrent = s.n === current
          const label = t(`names.${s.name}`)
          const name = t.markup(done ? "step.done" : isCurrent ? "step.current" : "step.next", { number: String(s.n), label, hidden: (chunks) => chunks })
          const circle = (
            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold ${isCurrent ? "bg-blue-600 text-white" : done ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`} aria-hidden="true">
              {done ? "✓" : s.n}
            </span>
          )
          return (
            <li key={s.n} aria-current={isCurrent ? "step" : undefined} className="flex items-center gap-1.5">
              {done && eventId ? (
                // aria-label rather than an sr-only prefix: name computation drops the space between
                // inline spans, giving « faite :Informations » to screen readers.
                <Link href={hrefs[s.n]} aria-label={name} className="flex items-center gap-1.5 rounded hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {circle}
                  <span className="text-gray-700">{label}</span>
                </Link>
              ) : (
                <span className="flex items-center gap-1.5">
                  {circle}
                  <span className={isCurrent ? "font-semibold text-gray-900" : "text-gray-700"}>
                    {t.rich(isCurrent ? "step.current" : "step.next", { number: String(s.n), label, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
                  </span>
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <Link href={hrefs.exit} className="text-sm text-gray-700 underline underline-offset-2 hover:text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        {t("leave")}
      </Link>
    </nav>
  )
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import { GapIcon } from "@/components/public/StepIcons"
import { siteFrame } from "@/lib/site-texts"

export type StepBoxItem = { title: string; text: string; icon: ReactNode }

/**
 * The steps of « how it works », drawn as boxes of the flow: one text, one picture. An arrow joins
 * each box to the next (below lg: pointing down, inside the box's own item; from lg: to the right,
 * in the gap). Shared by the home page and /fonctionnalites, each passing its own copy, so the
 * wording keeps a single source (FEATURES.md for the second). Arrows are decorative (aria-hidden):
 * the order is the list's, and the numeral is hidden too, the heading says « Étape n ». `children`
 * are extra list items after the last box (the home page's « Ensuite »).
 */
export default function StepBoxes({ steps, children }: { steps: StepBoxItem[]; children?: ReactNode }) {
  return (
    <ol role="list" className="mt-12 grid gap-x-14 lg:grid-cols-3">
      {steps.map((step, i) => (
        <li key={step.title} className="relative flex flex-col pb-2 lg:pb-0">
          <div className="flex-1 rounded-xl border-2 border-blue-600 bg-white p-6 dark:border-blue-400 dark:bg-gray-900 forced-colors:border-[CanvasText]">
            <div className="flex items-center gap-4">
              {step.icon}
              <h3 className="min-w-0 text-xl font-semibold text-gray-900 dark:text-gray-50">
                <span className="sr-only">{siteFrame("steps.number", { n: i + 1 })}</span>
                <span aria-hidden="true" className="mr-2 font-extrabold text-blue-700 dark:text-blue-300">{i + 1}.</span>
                {step.title}
              </h3>
            </div>
            <p className="mt-4 max-w-[65ch] text-base text-gray-700 leading-relaxed dark:text-gray-300">{step.text}</p>
          </div>
          {i < steps.length - 1 && (
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="mx-auto my-2 h-7 w-7 lg:absolute lg:-right-12 lg:top-1/2 lg:mx-0 lg:my-0 lg:h-8 lg:w-8 lg:-translate-y-1/2 lg:-rotate-90">
              <path className="fill-none stroke-blue-600 dark:stroke-blue-400 forced-colors:stroke-[CanvasText]" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" d="M12 3V20M5 13L12 20L19 13" />
            </svg>
          )}
        </li>
      ))}
      {children}
    </ol>
  )
}

/**
 * The way on from the last step, set apart and wider, said without arrows: what to do about a gap is
 * not one path. One copy for both pages that show the steps; pass it as the `children` of StepBoxes.
 */
export function NextStepBox() {
  return (
    <li className="mt-6 lg:col-span-3 lg:mt-8">
      <div className="flex items-center gap-5 rounded-xl border-2 border-blue-600 bg-blue-50 p-6 dark:border-blue-400 dark:bg-blue-950 forced-colors:border-[CanvasText]">
        <GapIcon />
        <div>
          <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-50">
            <span className="sr-only">{siteFrame("steps.nextLabel")}</span>
            {siteFrame("steps.nextTitle")}
          </h3>
          <p className="mt-2 max-w-[65ch] text-base text-gray-700 leading-relaxed dark:text-gray-300">{siteFrame("steps.nextText")}</p>
        </div>
      </div>
    </li>
  )
}

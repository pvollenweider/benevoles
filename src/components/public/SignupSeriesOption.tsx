"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useRhythm } from "@/components/public/useRhythm"
import { seriesUntil } from "@/lib/registration-series-copy"
import type { SignupSeriesChoice } from "@/lib/public-series-offer"

/**
 * « Venir chaque mardi » on the public form (#1921): an optional, unticked box per rule and slot
 * among the selected shifts. One box stands alone; several share a fieldset. The slot is in the
 * box's name (two rules on the same day stay apart), the end date and how to stop in its
 * description, always visible. Never invalid, so no error wiring.
 */
export default function SignupSeriesOption({ choices, confirmByEmail = false, checked, onChange }: {
  choices: SignupSeriesChoice[]
  /** The address is not proven: the series waits for a click in a separate email, said in the description. */
  confirmByEmail?: boolean
  checked: Set<string>
  onChange: (key: string, on: boolean) => void
}) {
  const t = useTranslations("signupForm.series")
  const rhythm = useRhythm()
  if (choices.length === 0) return null
  const boxes = choices.map((c) => {
    const id = `reg-series-${c.key.replace(/[^A-Za-z0-9_-]/g, "-")}`
    return (
      <div key={c.key}>
        <label className="flex items-start gap-3 cursor-pointer min-h-6">
          <input
            id={id}
            type="checkbox"
            checked={checked.has(c.key)}
            aria-describedby={`${id}-hint`}
            onChange={(e) => onChange(c.key, e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-gray-500 text-blue-600"
          />
          <span className="text-sm text-gray-700">
            {t("action", { rhythm: rhythm(c.offer) })}
            <span className="text-gray-600"> {t("slot", { role: c.slot.roleName, start: c.slot.startTime, end: c.slot.endTime })}</span>
          </span>
        </label>
        <p id={`${id}-hint`} className="pl-7 mt-1 text-xs text-gray-600">{t(confirmByEmail ? "hintByEmail" : "hint", { day: seriesUntil(c.offer.until) })}</p>
      </div>
    )
  })
  if (choices.length === 1) return <div data-series-option>{boxes}</div>
  return (
    <fieldset data-series-option className="space-y-3">
      <legend className="text-sm font-medium text-gray-800 mb-2">{t("legend")}</legend>
      {boxes}
    </fieldset>
  )
}

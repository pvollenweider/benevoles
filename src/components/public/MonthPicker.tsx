// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

"use client"

import { useId } from "react"
import { useTranslations } from "next-intl"

/**
 * Month chooser of a long event's public page (#866). A view filter, not navigation.
 *
 * - From the `sm` breakpoint: one button per month (aria-pressed), which fit on a few lines.
 * - On a phone: previous month, a native list of the months, next month, on one line. A season
 *   of permanences has a dozen months or more: as buttons they filled the whole first screen and
 *   pushed the dates out of sight.
 *
 * Only one of the two is displayed (display: none takes the other out of the accessibility tree).
 * The arrows use aria-disabled, not disabled: the focus stays on an arrow that reaches the first
 * or last month instead of falling back to the page.
 */

type Month = { key: string; label: string; days: unknown[] }

/** How the month was chosen: the list already reads the new option, a button does not. */
export type MonthChoiceSource = "button" | "list"

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={direction === "left" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"} />
    </svg>
  )
}

const stepButton =
  "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-gray-300 bg-white text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 aria-disabled:cursor-not-allowed aria-disabled:border-gray-200 aria-disabled:text-gray-300 aria-disabled:hover:bg-white forced-colors:aria-disabled:text-[GrayText]"

export function MonthPicker({ months, current, onChoose }: { months: Month[]; current: string; onChoose: (key: string, source: MonthChoiceSource) => void }) {
  const t = useTranslations("eventSchedule.months")
  const listId = useId()
  const index = Math.max(0, months.findIndex((m) => m.key === current))
  const previous = months[index - 1]
  const next = months[index + 1]

  return (
    <>
      <div role="group" aria-label={t("choose")} className="hidden sm:flex flex-wrap gap-2">
        {months.map((m) => {
          const pressed = m.key === current
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={pressed}
              onClick={() => onChoose(m.key, "button")}
              className={`min-h-11 px-4 rounded-xl border text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 forced-colors:aria-pressed:bg-[Highlight] ${pressed ? "bg-gray-900 text-white border-gray-900" : "border-gray-300 text-gray-700 hover:bg-gray-50"}`}
            >
              <span className="first-letter:uppercase inline-block">{m.label}</span>
              <span className="sr-only">, </span>
              <span className={`ml-1 ${pressed ? "text-gray-200" : "text-gray-600"}`}>({t("dates", { count: m.days.length })})</span>
            </button>
          )
        })}
      </div>

      <div className="flex items-center gap-2 sm:hidden">
        <button
          type="button"
          className={stepButton}
          aria-disabled={!previous}
          aria-label={previous ? t("previousNamed", { month: previous.label }) : t("previous")}
          onClick={() => previous && onChoose(previous.key, "button")}
        >
          <Chevron direction="left" />
        </button>
        <div className="relative min-w-0 flex-1">
          <label htmlFor={listId} className="sr-only">{t("choose")}</label>
          <select
            id={listId}
            value={months[index]?.key}
            onChange={(e) => onChoose(e.target.value, "list")}
            className="min-h-11 w-full appearance-none rounded-xl border-2 border-gray-500 bg-white py-2 pl-3 pr-8 text-base font-medium text-gray-900 focus-visible:border-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {months.map((m) => (
              <option key={m.key} value={m.key}>{`${capitalized(m.label)} (${t("dates", { count: m.days.length })})`}</option>
            ))}
          </select>
          <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute right-2 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-700 forced-colors:text-[CanvasText]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 7.5 10 12l4.5-4.5" />
          </svg>
        </div>
        <button
          type="button"
          className={stepButton}
          aria-disabled={!next}
          aria-label={next ? t("nextNamed", { month: next.label }) : t("next")}
          onClick={() => next && onChoose(next.key, "button")}
        >
          <Chevron direction="right" />
        </button>
      </div>
    </>
  )
}

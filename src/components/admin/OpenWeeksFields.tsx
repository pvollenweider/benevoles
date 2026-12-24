"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createContext } from "react"
import { openWeeksError, openWeeksHint, type OpenWeeksForm } from "@/lib/open-weeks-form"

export const OPEN_WEEKS_COUNT_ID = "event-open-weeks-count"

/**
 * The rolling window proposed on the new-event page (#1918), chosen above the blank form and the
 * templates and sent with whichever creates the event. Null outside that page.
 */
export const NewEventOpenWeeks = createContext<OpenWeeksForm | null>(null)

/**
 * « Ouvrir les créneaux au fil des semaines » (#1922): the box, then its number right after it,
 * mounted only while ticked. Shared by the event's settings and the new-event page.
 */
export default function OpenWeeksFields({ value, onChange, timeZone, className = "" }: {
  value: OpenWeeksForm
  onChange: (next: OpenWeeksForm) => void
  /** Given for an existing event: says up to which day the shifts are open today. */
  timeZone?: string
  className?: string
}) {
  const error = openWeeksError(value)
  const today = timeZone ? openWeeksHint(value, new Date(), timeZone) ?? "" : null
  return (
    <>
      <div id="event-open-weeks" className={`flex items-start gap-2 ${className}`}>
        <input
          id="event-open-weeks-on"
          type="checkbox"
          aria-describedby="event-open-weeks-hint"
          checked={value.on}
          onChange={(e) => onChange({ ...value, on: e.target.checked })}
          className="mt-1 h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500"
        />
        <div>
          <label htmlFor="event-open-weeks-on" className="text-sm font-medium text-gray-700">Ouvrir les créneaux au fil des semaines</label>
          <p id="event-open-weeks-hint" className="text-xs text-gray-600">
            Pour une activité longue (une saison, une année) : la page d&apos;inscription ne montre que les créneaux des prochaines semaines, et la suite s&apos;ouvre chaque jour. Vous voyez toujours tous les créneaux.
          </p>
        </div>
      </div>
      {value.on && (
        <div className="mt-2 ml-6 max-w-xs">
          <label htmlFor={OPEN_WEEKS_COUNT_ID} className="block text-sm font-medium text-gray-700 mb-1">Semaines à l&apos;avance</label>
          <input
            id={OPEN_WEEKS_COUNT_ID}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            aria-required="true"
            value={value.weeks}
            onChange={(e) => onChange({ ...value, weeks: e.target.value })}
            aria-invalid={error ? true : undefined}
            aria-describedby={[today !== null && "event-open-weeks-today", error && "event-open-weeks-error"].filter(Boolean).join(" ") || undefined}
            className={`w-full border border-gray-500 rounded-xl px-3 py-2.5 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500${error ? " !border-red-600" : ""}`}
          />
          {today !== null && <p id="event-open-weeks-today" className="text-xs text-gray-700 mt-1">{today}</p>}
          {/* Always mounted: an error that appears while typing is voiced (polite). */}
          <div aria-live="polite">{error && <p id="event-open-weeks-error" className="text-xs text-red-700 mt-1">{error}</p>}</div>
        </div>
      )}
    </>
  )
}

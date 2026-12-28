"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import RequiredMark from "@/components/RequiredMark"
import DocMoreLink from "@/components/DocMoreLink"
import { useRegistrantWord } from "@/components/public/RegistrantWordContext"
import {
  rosterAnonymousLabel, ROSTER_CHANGE_ANYTIME, ROSTER_DOC_TOPIC, ROSTER_NAME_PLACEHOLDER, ROSTER_VISIBILITY_LEAD, ROSTER_VISIBILITY_TITLE,
} from "@/lib/shift-roster-text"
import type { RosterVisibility } from "@/lib/shift-roster"
import { RosterName } from "./RosterName"

/**
 * « Visibilité »: how the others see the person on the planning, by name or « anonyme ». The same
 * two radios on the sign-up form (required, none chosen beforehand: the answer is the consent) and
 * on « Mes inscriptions ». The first option is the name exactly as it will be shown.
 */
export default function RosterVisibilityChoice({ id, value, onChange, displayName, docHref, error, required = false }: {
  /** Prefix of the ids: `${id}-name`, `${id}-anonymous`, `${id}-error`. */
  id: string
  value: RosterVisibility | null
  onChange: (value: RosterVisibility) => void
  /** « Aline M. », or null while the name is not typed. */
  displayName: string | null
  docHref: string
  error?: string | null
  required?: boolean
}) {
  const word = useRegistrantWord()
  const options: { value: RosterVisibility; label: React.ReactNode }[] = [
    { value: "name", label: displayName ? <RosterName name={displayName} /> : ROSTER_NAME_PLACEHOLDER },
    { value: "anonymous", label: rosterAnonymousLabel(word) },
  ]
  return (
    <div>
      {/* The red frame around the fieldset, not on it: its own border would cross the legend's two lines. */}
      <div className={error ? "rounded-xl border border-red-600 p-2" : undefined}>
        <fieldset className="min-w-0">
          <legend className="text-sm text-gray-700">
            <span className="block font-medium">{ROSTER_VISIBILITY_TITLE}{required && <RequiredMark />}</span>
            <span className="block">{ROSTER_VISIBILITY_LEAD}</span>
          </legend>
          {/* Side by side, as the event's own questions (SignupQuestions); a long name wraps them. */}
          <div className="mt-1 flex flex-wrap gap-x-5">
            {options.map((o) => (
              <label key={o.value} htmlFor={`${id}-${o.value}`} className="flex min-h-8 min-w-0 cursor-pointer items-center gap-2 text-sm text-gray-900">
                <input
                  id={`${id}-${o.value}`}
                  type="radio"
                  name={id}
                  value={o.value}
                  checked={value === o.value}
                  required={required}
                  aria-invalid={!!error}
                  aria-describedby={error ? `${id}-error` : undefined}
                  onChange={() => onChange(o.value)}
                  className="h-4 w-4 shrink-0 border-gray-500 text-blue-600"
                />
                <span className="min-w-0 break-words">{o.label}</span>
              </label>
            ))}
          </div>
          {error && <p id={`${id}-error`} className="text-xs text-red-700">{error}</p>}
        </fieldset>
      </div>
      <p className="text-xs text-gray-600">{ROSTER_CHANGE_ANYTIME} <DocMoreLink href={docHref} about={ROSTER_DOC_TOPIC} /></p>
    </div>
  )
}

"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { EVENT_KIND_CHOICES } from "@/lib/event-kind-copy"
import type { EventKind } from "@/lib/event-kind"

/** The two kinds of event (#2049) as radios, for the event and for the organisation's default. */
export default function EventKindRadios({ id, legend, hint, value, onChange }: { id: string; legend: string; hint?: string; value: EventKind; onChange: (kind: EventKind) => void }) {
  return (
    <fieldset aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="text-sm font-medium text-gray-700">{legend}</legend>
      {hint && <p id={`${id}-hint`} className="text-xs text-gray-600 mt-1">{hint}</p>}
      {EVENT_KIND_CHOICES.map((c) => (
        <label key={c.value} htmlFor={`${id}-${c.value}`} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5">
          <input
            id={`${id}-${c.value}`}
            type="radio"
            name={id}
            value={c.value}
            checked={value === c.value}
            aria-labelledby={`${id}-${c.value}-label`}
            aria-describedby={`${id}-${c.value}-about`}
            onChange={() => onChange(c.value)}
            className="mt-0.5 h-5 w-5 shrink-0"
          />
          <span>
            <span id={`${id}-${c.value}-label`} className="block text-sm font-medium text-gray-700">{c.label}</span>
            <span id={`${id}-${c.value}-about`} className="block text-xs text-gray-600">{c.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

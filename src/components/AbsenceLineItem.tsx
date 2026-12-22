// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { AbsenceLine } from "@/lib/volunteer-absence-copy"

/**
 * One registration of an absence preview (#1923, critique F3): the date on its own line in
 * semibold, then the hours, event and poste. The visible « · » is hidden from screen readers, which
 * hear a comma instead (the middle dot is read inconsistently or not at all).
 */
export default function AbsenceLineItem({ line }: { line: AbsenceLine }) {
  const rest = [...line.details, ...(line.status ? [line.status] : [])].filter(Boolean)
  return (
    <li>
      <span className="block font-semibold text-gray-900">{line.date}</span>
      <span className="block text-gray-700">
        <span className="sr-only">, </span>
        {rest.map((part, i) => (
          <span key={i}>
            {i > 0 && <><span aria-hidden="true"> · </span><span className="sr-only">, </span></>}
            {part}
          </span>
        ))}
      </span>
    </li>
  )
}

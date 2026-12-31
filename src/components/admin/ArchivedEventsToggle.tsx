"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useId, useState, type ReactNode } from "react"

/**
 * The archived events of the events list, folded by default (#1634): they take room for nothing
 * once archived. A disclosure button (aria-expanded) over the rows, which the server renders and
 * hands over as children.
 */
export default function ArchivedEventsToggle({ count, children }: { count: number; children: ReactNode }) {
  const t = useTranslations("eventList")
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 text-sm font-medium text-gray-800 border border-gray-300 bg-white rounded-lg px-3 py-2 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <span aria-hidden="true">{open ? "▾" : "▸"}</span>
        {t("archived", { count })}
      </button>
      <div id={panelId} hidden={!open} className="space-y-3 mt-3">
        {children}
      </div>
    </div>
  )
}

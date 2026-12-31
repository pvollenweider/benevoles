"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useAnnounceDone } from "@/components/admin/AnnounceProvider"

/**
 * « Désarchiver » on an archived event of the events list (#1634). The event goes back to draft,
 * never straight to published: its dates are past and nothing becomes visible to the public until
 * the organiser publishes it again. Same PATCH as every status change.
 */
export default function UnarchiveButton({ eventId, eventTitle }: { eventId: string; eventTitle: string }) {
  const t = useTranslations("eventList")
  const router = useRouter()
  const done = useAnnounceDone()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function unarchive() {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicStatus: "draft" }),
      })
      if (!res.ok) throw new Error()
      done(t("unarchive.done", { eventTitle }), "page-heading")
      router.refresh()
    } catch {
      setError(t("unarchive.failed"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void unarchive()}
        aria-disabled={loading || undefined}
        className="text-xs text-gray-700 hover:text-gray-900 border border-gray-300 rounded-lg px-2 py-1 transition-colors aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        {loading ? t("unarchive.busy") : t("unarchive.unarchive")}
        <span className="sr-only"> {eventTitle}</span>
      </button>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  )
}

"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { announce } from "@/lib/announce"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import EventKindRadios from "@/components/admin/EventKindRadios"
import { eventKindRecap } from "@/lib/event-kind-copy"
import type { EventKind } from "@/lib/event-kind"

/**
 * The kind of an existing event (#2049), on its information page: apart from the autosaved form,
 * since the change hides or brings back whole features and is explained first.
 */
export default function EventKindOption({ eventId, initialKind }: { eventId: string; initialKind: EventKind }) {
  const t = useTranslations("eventSettings")
  const tConfirm = useTranslations("eventConfirmations")
  const tActions = useTranslations("eventActions")
  const router = useRouter()
  const [saved, setSaved] = useState(initialKind)
  const [kind, setKind] = useState(initialKind)
  const [asking, setAsking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState<string | null>(null)

  function ask() {
    if (kind === saved) { announce(setStatus, t("kind.same", { saved: tActions(`kind.choices.${saved}.label`) })); return }
    setStatus("")
    setError(null)
    setAsking(true)
  }

  async function confirm() {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/events/${eventId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }) })
      if (res.ok) {
        setSaved(kind)
        setAsking(false)
        announce(setStatus, t("kind.saved", { kind: tActions(`kind.choices.${kind}.label`) }))
        // The settings shown on this page follow the kind.
        router.refresh()
      } else {
        const d = await res.json().catch(() => ({}))
        setError(typeof d.error === "string" ? d.error : t("kind.saveFailed"))
      }
    } catch {
      setError(t("kind.offline"))
    }
    setSaving(false)
  }

  return (
    <section aria-labelledby="event-kind-title" className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
      <h2 id="event-kind-title" className="text-base font-semibold text-gray-900">{tActions("kind.title")}</h2>
      <EventKindRadios id="event-kind" legend={t("kind.legend")} value={kind} onChange={(k) => { setKind(k); setStatus("") }} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={ask}
          className="bg-blue-600 text-white text-sm font-medium px-4 py-2 min-h-11 rounded-xl hover:bg-blue-700 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {t("kind.save")}
        </button>
        <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      </div>
      {asking && (
        <ConfirmActionModal
          recap={eventKindRecap(tConfirm, kind)}
          busy={saving}
          error={error}
          onConfirm={() => void confirm()}
          onCancel={() => { setAsking(false); setKind(saved) }}
        />
      )}
    </section>
  )
}

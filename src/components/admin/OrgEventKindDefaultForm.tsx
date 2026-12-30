"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useState } from "react"
import { useRouter } from "next/navigation"
import { announce } from "@/lib/announce"
import EventKindRadios from "@/components/admin/EventKindRadios"
import { EVENT_KIND_TITLE } from "@/lib/event-kind-copy"
import type { EventKind } from "@/lib/event-kind"

/** The kind a new event starts with (#2049), Paramètres (owners). */
export default function OrgEventKindDefaultForm({ initialValue }: { initialValue: EventKind }) {
  const router = useRouter()
  const [value, setValue] = useState(initialValue)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")

  async function save() {
    if (saving) return
    setSaving(true)
    setStatus("")
    setError("")
    try {
      const res = await fetch("/api/admin/settings/organization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventKindDefault: value }),
      })
      if (res.ok) {
        announce(setStatus, "Paramètre enregistré.")
        // The default title of the public page, named in a card above, follows it.
        router.refresh()
      } else {
        const d = await res.json().catch(() => ({}))
        announce(setError, typeof d.error === "string" ? d.error : "Le paramètre n'a pas pu être enregistré. Réessayez.")
      }
    } catch {
      announce(setError, "Le paramètre n'a pas pu être enregistré. Vérifiez votre connexion, puis réessayez.")
    }
    setSaving(false)
  }

  return (
    <section aria-labelledby="org-event-kind-title" className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
      <h2 id="org-event-kind-title" className="text-sm font-semibold text-gray-800">{EVENT_KIND_TITLE}</h2>
      <EventKindRadios
        id="org-event-kind"
        legend="Type des nouveaux événements"
        hint="Vos événements existants ne changent pas : chacun garde son type. Ce choix adapte aussi les textes par défaut de votre page publique."
        value={value}
        onChange={(k) => { if (!saving) { setValue(k); setStatus(""); setError("") } }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          aria-disabled={saving || undefined}
          className="bg-blue-600 text-white text-sm font-medium px-4 py-2 min-h-11 rounded-xl hover:bg-blue-700 aria-disabled:opacity-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          Enregistrer
        </button>
        {saving && <span className="text-sm text-gray-700">Enregistrement…</span>}
        <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      </div>
      <p role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error}</p>
    </section>
  )
}

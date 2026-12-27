"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useState } from "react"
import { useRouter } from "next/navigation"
import { announce } from "@/lib/announce"
import type { RegistrantWord } from "@/lib/registrant-word"

const CHOICES: { value: RegistrantWord; label: string; example: string }[] = [
  { value: "benevole", label: "Bénévole (par défaut)", example: "Exemple : « Afficher mon nom aux autres bénévoles »." },
  { value: "membre", label: "Membre", example: "Exemple : « Afficher mon nom aux autres membres »." },
]

/**
 * How the people who sign up are called (#1919), Paramètres (owners). Saved with its button: arrow
 * keys select a radio as they move, and the word is public at once.
 */
export default function OrgRegistrantWordForm({ initialValue }: { initialValue: RegistrantWord }) {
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
        body: JSON.stringify({ registrantWord: value }),
      })
      if (res.ok) {
        announce(setStatus, "Paramètre enregistré.")
        // The default title of the public page, named in the card above, follows the word.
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
    <section aria-labelledby="org-word-title" className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
      <h2 id="org-word-title" className="text-sm font-semibold text-gray-800">Bénévoles ou membres</h2>
      <fieldset aria-describedby="org-word-hint" className="space-y-1">
        <legend className="text-sm font-medium text-gray-700">Comment appeler les personnes qui s&apos;inscrivent</legend>
        <p id="org-word-hint" className="text-xs text-gray-600">
          Ce mot apparaît sur les pages qu&apos;elles voient et dans leurs emails. Vos écrans, les PDF et l&apos;attestation d&apos;heures gardent «&nbsp;bénévole&nbsp;», et la convention des bénévoles garde son nom.
        </p>
        {CHOICES.map((c) => (
          <label key={c.value} htmlFor={`org-word-${c.value}`} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5">
            <input
              id={`org-word-${c.value}`}
              type="radio"
              name="org-word"
              value={c.value}
              checked={value === c.value}
              aria-labelledby={`org-word-${c.value}-label`}
              aria-describedby={`org-word-${c.value}-example`}
              onChange={() => { if (!saving) { setValue(c.value); setStatus(""); setError("") } }}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <span>
              <span id={`org-word-${c.value}-label`} className="block text-sm font-medium text-gray-700">{c.label}</span>
              <span id={`org-word-${c.value}-example`} className="block text-xs text-gray-600">{c.example}</span>
            </span>
          </label>
        ))}
      </fieldset>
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

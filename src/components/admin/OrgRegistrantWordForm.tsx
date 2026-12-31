"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { announce } from "@/lib/announce"
import type { RegistrantWord } from "@/lib/registrant-word"

const CHOICES: RegistrantWord[] = ["benevole", "membre"]

/**
 * How the people who sign up are called (#1919), Paramètres (owners). Saved with its button: arrow
 * keys select a radio as they move, and the word is public at once.
 */
export default function OrgRegistrantWordForm({ initialValue }: { initialValue: RegistrantWord }) {
  const t = useTranslations("orgSettings")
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
        announce(setStatus, t("saved"))
        // The default title of the public page, named in the card above, follows the word.
        router.refresh()
      } else {
        const d = await res.json().catch(() => ({}))
        announce(setError, typeof d.error === "string" ? d.error : t("saveFailed"))
      }
    } catch {
      announce(setError, t("saveOffline"))
    }
    setSaving(false)
  }

  return (
    <section aria-labelledby="org-word-title" className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
      <h2 id="org-word-title" className="text-sm font-semibold text-gray-800">{t("word.title")}</h2>
      <fieldset aria-describedby="org-word-hint" className="space-y-1">
        <legend className="text-sm font-medium text-gray-700">{t("word.legend")}</legend>
        <p id="org-word-hint" className="text-xs text-gray-600">
          {t("word.hint")}
        </p>
        {CHOICES.map((word) => (
          <label key={word} htmlFor={`org-word-${word}`} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5">
            <input
              id={`org-word-${word}`}
              type="radio"
              name="org-word"
              value={word}
              checked={value === word}
              aria-labelledby={`org-word-${word}-label`}
              aria-describedby={`org-word-${word}-example`}
              onChange={() => { if (!saving) { setValue(word); setStatus(""); setError("") } }}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <span>
              <span id={`org-word-${word}-label`} className="block text-sm font-medium text-gray-700">{t(`word.choices.${word}.label`)}</span>
              <span id={`org-word-${word}-example`} className="block text-xs text-gray-600">{t(`word.choices.${word}.example`)}</span>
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
          {t("save")}
        </button>
        {saving && <span className="text-sm text-gray-700">{t("saving")}</span>}
        <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      </div>
      <p role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error}</p>
    </section>
  )
}

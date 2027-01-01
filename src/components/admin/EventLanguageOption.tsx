"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useState } from "react"
import { AUTOMATIC, LANGUAGE_NAMES } from "@/i18n/language-choice"
import { announce } from "@/lib/announce"

/**
 * The language an event's public page is shown in first (#1981, beta), on its information page, apart
 * from the autosaved form. Shown where the association offers several languages.
 */
export default function EventLanguageOption({ eventId, initialLanguage, offered }: { eventId: string; initialLanguage: string | null; offered: readonly string[] }) {
  const t = useTranslations("eventSettings")
  const [value, setValue] = useState(initialLanguage && offered.includes(initialLanguage) ? initialLanguage : AUTOMATIC)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setStatus("")
    setError("")
    try {
      const res = await fetch(`/api/admin/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: value === AUTOMATIC ? null : value }),
      })
      if (res.ok) announce(setStatus, t("language.saved"))
      else {
        const d = await res.json().catch(() => ({}))
        announce(setError, typeof d.error === "string" ? d.error : t("language.failed"))
      }
    } catch {
      announce(setError, t("language.offline"))
    }
    setSaving(false)
  }

  return (
    <section aria-labelledby="event-language-title" className="bg-white border border-gray-200 rounded-2xl p-5">
      <h2 id="event-language-title" className="text-base font-semibold text-gray-900">
        {t.rich("language.title", { span: (chunks) => <span className="ml-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-700">{chunks}</span> })}
      </h2>
      <form onSubmit={save} className="mt-3 space-y-3">
        <div>
          <label htmlFor="event-language" className="block text-sm font-medium text-gray-700 mb-1">{t("language.label")}</label>
          <select
            id="event-language"
            value={value}
            aria-describedby="event-language-hint"
            onChange={(e) => { setValue(e.target.value); setStatus(""); setError("") }}
            className="w-full border border-gray-500 rounded-xl px-3 py-2 min-h-11 text-sm bg-white text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <option value={AUTOMATIC}>{t("language.auto")}</option>
            {offered.map((language) => <option key={language} value={language} lang={language}>{LANGUAGE_NAMES[language]}</option>)}
          </select>
          <p id="event-language-hint" className="mt-1 text-xs text-gray-600">{t("language.hint")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            aria-disabled={saving || undefined}
            className="bg-blue-600 text-white text-sm font-medium px-4 py-2 min-h-11 rounded-xl hover:bg-blue-700 aria-disabled:opacity-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {t("language.save")}
          </button>
          <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
        </div>
        <p role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error}</p>
      </form>
    </section>
  )
}

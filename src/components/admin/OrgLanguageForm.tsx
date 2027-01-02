"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useState } from "react"
import { LANGUAGE_NAMES } from "@/i18n/language-choice"
import { announce } from "@/lib/announce"

/**
 * « Langue par défaut » (#1981), Paramètres (owners): the language an association's pages open in.
 * Everyone can change language on the page itself. Saved with its button, like the other options.
 */
export default function OrgLanguageForm({ initial, offered }: { initial: string; offered: readonly string[] }) {
  const t = useTranslations("orgSettings")
  const [first, setFirst] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")

  async function save() {
    if (saving) return
    setSaving(true)
    setStatus(t("saving"))
    setError("")
    try {
      const res = await fetch("/api/admin/settings/organization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ defaultLanguage: first }),
      })
      if (res.ok) announce(setStatus, t("saved"))
      else {
        setStatus("")
        const d = await res.json().catch(() => ({}))
        announce(setError, typeof d.error === "string" ? d.error : t("saveFailed"))
      }
    } catch {
      setStatus("")
      announce(setError, t("saveOffline"))
    }
    setSaving(false)
  }

  return (
    <section aria-labelledby="org-language-title" className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
      <h2 id="org-language-title" className="text-sm font-semibold text-gray-800">{t("language.title")}</h2>
      <div>
        <label htmlFor="org-default-language" className="block text-sm font-medium text-gray-700 mb-1">{t("language.label")}</label>
        <select
          id="org-default-language"
          value={first}
          aria-describedby="org-default-language-hint"
          onChange={(e) => { setFirst(e.target.value); setStatus(""); setError("") }}
          className="w-full border border-gray-500 rounded-xl px-3 py-2 min-h-11 text-sm bg-white text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {offered.map((language) => <option key={language} value={language} lang={language}>{LANGUAGE_NAMES[language]}</option>)}
        </select>
        <p id="org-default-language-hint" className="mt-1 text-xs text-gray-600">{t("language.hint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          aria-disabled={saving || undefined}
          className="bg-blue-600 text-white text-sm font-medium px-4 py-2 min-h-11 rounded-xl hover:bg-blue-700 aria-disabled:opacity-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {t("save")}
        </button>
        <p role="status" className={!status ? "sr-only" : saving ? "text-sm text-gray-700" : "text-sm text-green-800"}>{status}</p>
      </div>
      <p role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error}</p>
    </section>
  )
}

"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { DEFAULT_LOCALE, ENGLISH } from "@/i18n/locales"
import { LANGUAGE_NAMES } from "@/i18n/language-choice"
import { announce } from "@/lib/announce"

/**
 * « Proposer aussi l'anglais » (#1981, beta), Paramètres (owners): the languages an association offers
 * besides French, and the one shown to who reads none of them. Saved with its button, like the other options of the page. Shown while the
 * organisation can adopt the capability, or while it offers a language.
 */
export default function OrgLanguagesForm({ initialLanguages, initialDefault = null }: { initialLanguages: string[]; initialDefault?: string | null }) {
  const t = useTranslations("orgSettings")
  const router = useRouter()
  const [value, setValue] = useState(initialLanguages.includes(ENGLISH))
  const [first, setFirst] = useState(initialDefault ?? DEFAULT_LOCALE)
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
        body: JSON.stringify({ languages: value ? [ENGLISH] : [], defaultLanguage: value ? first : DEFAULT_LOCALE }),
      })
      if (res.ok) {
        announce(setStatus, t("saved"))
        // The account page offers the choice, or stops: the pages are asked again.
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
    <section aria-labelledby="org-languages-title" className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
      <h2 id="org-languages-title" className="text-sm font-semibold text-gray-800">
        {t.rich("languages.title", { span: (chunks) => <span className="ml-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-700">{chunks}</span> })}
      </h2>
      <label htmlFor="org-languages" className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          id="org-languages"
          type="checkbox"
          checked={value}
          aria-labelledby="org-languages-label"
          aria-describedby="org-languages-hint"
          onChange={(e) => { setValue(e.target.checked); setStatus(""); setError("") }}
          className="mt-0.5 h-5 w-5 shrink-0"
        />
        <span>
          <span id="org-languages-label" className="block text-sm font-medium text-gray-700">{t("languages.label")}</span>
          <span id="org-languages-hint" className="block text-xs text-gray-600">{t("languages.hint")}</span>
        </span>
      </label>
      {value && (
        <div>
          <label htmlFor="org-default-language" className="block text-sm font-medium text-gray-700 mb-1">{t("languages.default.label")}</label>
          <select
            id="org-default-language"
            value={first}
            aria-describedby="org-default-language-hint"
            onChange={(e) => { setFirst(e.target.value); setStatus(""); setError("") }}
            className="w-full border border-gray-500 rounded-xl px-3 py-2 min-h-11 text-sm bg-white text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {[DEFAULT_LOCALE, ENGLISH].map((language) => <option key={language} value={language} lang={language}>{LANGUAGE_NAMES[language]}</option>)}
          </select>
          <p id="org-default-language-hint" className="mt-1 text-xs text-gray-600">{t("languages.default.hint")}</p>
        </div>
      )}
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

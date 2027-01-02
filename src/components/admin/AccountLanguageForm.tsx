"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { languageName } from "@/i18n/locales"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { AUTOMATIC, forgetLanguage } from "@/i18n/language-choice"
import { announce } from "@/lib/announce"

/**
 * The organiser's own language (#1981), « Mon compte »: kept in the account, for their screens and
 * their emails; the route gives it to this session at once. Shown where the association offers several languages.
 */
export default function AccountLanguageForm({ initialLanguage, offered }: { initialLanguage: string | null; offered: readonly string[] }) {
  const t = useTranslations("account")
  const router = useRouter()
  const [value, setValue] = useState(initialLanguage ?? AUTOMATIC)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState("")
  const [refreshing, startTransition] = useTransition()

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setSaved(false)
    setError("")
    try {
      const res = await fetch("/api/admin/account/language", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: value === AUTOMATIC ? null : value }),
      })
      if (res.ok) {
        // « Automatique » undoes a choice made on this browser as well, on the sign-in page for instance.
        if (value === AUTOMATIC) forgetLanguage()
        // Said once the page has come back, so in the new language.
        setSaved(true)
        startTransition(() => router.refresh())
      } else announce(setError, t("language.failed"))
    } catch {
      announce(setError, t("language.offline"))
    }
    setSaving(false)
  }

  return (
    <section id="language" tabIndex={-1} aria-labelledby="language-heading" className="bg-white rounded-2xl border border-gray-200 p-6 scroll-mt-4 focus:outline-none">
      <h2 id="language-heading" className="text-sm font-semibold text-gray-900 mb-4">{t("language.title")}</h2>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="account-language" className="block text-sm font-medium text-gray-700 mb-1">{t("language.label")}</label>
          <select
            id="account-language"
            value={value}
            onChange={(e) => { setValue(e.target.value); setSaved(false); setError("") }}
            className="w-full border border-gray-500 rounded-xl px-3 py-2 min-h-11 text-sm bg-white text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <option value={AUTOMATIC}>{t("language.auto")}</option>
            {offered.map((language) => <option key={language} value={language} lang={language}>{languageName(language)}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            aria-disabled={saving || undefined}
            className="bg-blue-600 text-white text-sm font-medium px-4 py-2 min-h-11 rounded-xl hover:bg-blue-700 aria-disabled:opacity-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {t("language.save")}
          </button>
          {saving && <span className="text-sm text-gray-700">{t("language.saving")}</span>}
          <p role="status" className={saved && !refreshing ? "text-sm text-green-800" : "sr-only"}>{saved && !refreshing ? t("language.saved") : ""}</p>
        </div>
        <p role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error}</p>
      </form>
    </section>
  )
}

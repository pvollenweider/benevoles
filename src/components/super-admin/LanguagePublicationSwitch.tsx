"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { ENGLISH, LANGUAGE_NAMES, type Language } from "@/i18n/locales"
import { ENGLISH_ROOT } from "@/i18n/site-paths"
import { useSubmit } from "@/lib/use-submit"
import { announce } from "@/lib/announce"
import FormStatus from "@/components/FormStatus"

/**
 * Publishes or withdraws a language (#1981), with the public site for English. One button whose label says what it does; the
 * new state is announced once and the focus stays on the button (as SignupSwitch).
 */
export default function LanguagePublicationSwitch({ language, initial }: { language: Language; initial: boolean }) {
  const t = useTranslations("operatorBeta")
  const english = language === ENGLISH
  const say = (key: "title" | "stateOpen" | "stateClosed" | "open" | "close" | "opened" | "closed") => (english ? t(`site.${key}`) : t(`language.${key}`, { name: LANGUAGE_NAMES[language] }))
  const id = useId()
  const [open, setOpen] = useState(initial)
  const [outcome, setOutcome] = useState("")
  const { submit, busy, error } = useSubmit()

  async function toggle() {
    if (busy) return
    const result = await submit<{ open: boolean }>(() => fetch("/api/super-admin/english-site", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language, open: !open }),
    }))
    if (!result.ok) return
    setOpen(result.data.open)
    announce(setOutcome, say(result.data.open ? "opened" : "closed"))
  }

  return (
    <section aria-labelledby={`${id}-title`} className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
      <h2 id={`${id}-title`} className="text-base font-semibold text-gray-900">{say("title")}</h2>
      <p className="text-sm text-gray-800">{say(open ? "stateOpen" : "stateClosed")}</p>
      {english && <p className="text-sm">
        <a href={ENGLISH_ROOT} className="text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("site.see")}</a>
      </p>}
      <FormStatus status={outcome} error={error} errorId={`${id}-error`} />
      <button
        type="button"
        onClick={() => void toggle()}
        aria-disabled={busy || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`text-sm px-4 py-2 rounded-xl font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${open ? "border border-red-300 text-red-700 hover:bg-red-50" : "bg-green-700 text-white hover:bg-green-800"} ${busy ? "cursor-wait" : ""}`}
      >
        {say(open ? "close" : "open")}
      </button>
    </section>
  )
}

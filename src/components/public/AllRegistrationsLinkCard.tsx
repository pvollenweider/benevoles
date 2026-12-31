"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTeamName } from "@/components/public/TeamNameContext"
import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { replyText } from "@/i18n/reply"
import { useState } from "react"
import { requireTokenPath } from "@/lib/token-path"

/**
 * « Retrouver toutes mes inscriptions » on an event's personal page (#1429, lot A): the old link
 * only emails the organisation-wide link to the known address. It never displays or returns it,
 * and the answer is the same whatever happens behind the request.
 */
export default function AllRegistrationsLinkCard({ token }: { token: string }) {
  const t = useTranslations("myPage.allLink")
  const tReplies = useTranslations("replies")
  const ownLang = frenchLang(useLocale())
  const team = useTeamName()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  /** The answer is a sentence of the server the page has no text for: French. */
  const [frenchAnswer, setFrenchAnswer] = useState(false)

  async function send() {
    if (busy) return
    setBusy(true)
    setMessage(null)
    setFailed(false)
    setFrenchAnswer(false)
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, "/org-link"), { method: "POST" })
      const data = await res.json().catch(() => ({}))
      setFailed(!res.ok)
      const answer = replyText(data, tReplies)
      setFrenchAnswer(!!answer?.french)
      setMessage(answer?.text ?? t(res.ok ? "sent" : "failed"))
    } catch {
      setFailed(true)
      setMessage(t("offline"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="all-registrations-title" className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
      <h2 id="all-registrations-title" className="text-sm font-semibold text-gray-900">{t("title")}</h2>
      <p className="text-sm text-gray-700">
        {t("text", { team })}
      </p>
      <button
        type="button"
        onClick={send}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        className="text-sm font-medium text-blue-700 border border-blue-600 rounded-lg px-3 py-1.5 min-h-11 hover:bg-blue-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        {busy ? t("sending") : t("send")}
      </button>
      <p role="status" aria-live="polite" lang={message && frenchAnswer ? ownLang : undefined} className={`text-sm ${failed ? "text-red-700" : "text-gray-700"}`}>{message}</p>
    </section>
  )
}

"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTeamName } from "@/components/public/TeamNameContext"
import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { replyText } from "@/i18n/reply"
import { useState } from "react"
import { lastLinkEmailMoment } from "@/lib/personal-link"
import { orgContactHref } from "@/lib/mission-brief"
import { requireTokenPath } from "@/lib/token-path"

type Props = {
  token: string
  linkEmailedAt: string | null
  timeZone: string
  contactEmail: string | null
  eventTitle: string
}

/**
 * The personal link explained on the personal page (#376): private, when it was last emailed,
 * a button to get it again, and how to reach the organization.
 */
export default function PersonalLinkPanel({ token, linkEmailedAt, timeZone, contactEmail, eventTitle }: Props) {
  const t = useTranslations("myPage.link")
  const tReplies = useTranslations("replies")
  const tCommon = useTranslations("common")
  const ownLang = frenchLang(useLocale())
  const team = useTeamName()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  /** The answer is a sentence of the server the page has no text for: French. */
  const [frenchAnswer, setFrenchAnswer] = useState(false)

  async function resend() {
    if (busy) return
    setBusy(true)
    setMessage(null)
    setFailed(false)
    setFrenchAnswer(false)
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, "/resend-link"), { method: "POST" })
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

  const last = lastLinkEmailMoment(tCommon, linkEmailedAt, timeZone)
  return (
    <section aria-labelledby="personal-link-title" className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
      <h2 id="personal-link-title" className="text-xs font-semibold text-gray-600">{t("title")}</h2>
      <p className="text-sm text-gray-800">{t("text")}</p>
      <p className="text-xs text-gray-600">{last ? t("last", { when: last }) : t("sentAtSignup")}</p>
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={resend}
          aria-disabled={busy || undefined}
          aria-busy={busy || undefined}
          className={`text-sm font-medium text-blue-700 border border-blue-600 rounded-lg px-3 py-1.5 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${busy ? "opacity-70 cursor-not-allowed" : ""}`}
        >
          {busy ? t("sending") : t("send")}
        </button>
        {contactEmail && (
          <a
            href={orgContactHref(contactEmail, eventTitle)}
            className="text-sm text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {t("contact", { team })}
          </a>
        )}
      </div>
      <p role="status" aria-live="polite" lang={message && frenchAnswer ? ownLang : undefined} className={`text-sm ${failed ? "text-red-700" : "text-gray-700"}`}>{message}</p>
    </section>
  )
}

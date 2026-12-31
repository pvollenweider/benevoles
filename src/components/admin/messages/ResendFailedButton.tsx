"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useState } from "react"
import FormStatus from "@/components/FormStatus"
import { useSubmit } from "@/lib/use-submit"

/** « Renvoyer les N emails en échec » of one targeted message (#467). */
export default function ResendFailedButton({ eventId, messageId, count, subject }: { eventId: string; messageId: string; count: number; subject: string }) {
  const t = useTranslations("sentMessages")
  const { submit, busy, error, status, setStatus } = useSubmit()
  const [done, setDone] = useState(false)

  async function resend() {
    if (busy || done) return
    const outcome = await submit<{ resent: number }>(() => fetch(`/api/admin/events/${eventId}/messages/${messageId}/resend-failed`, { method: "POST" }), { fallback: t("resend.failed") })
    if (!outcome.ok) return
    setDone(true)
    const n = outcome.data.resent
    setStatus(n === 0 ? t("resend.nothing") : t("resend.done", { count: n }))
  }

  return (
    <div className="space-y-1">
      {/* Stays in place once used (no refresh), so focus and the status stay where they are. */}
      <button
          type="button"
          onClick={resend}
          aria-disabled={busy || done || undefined}
          className={`text-sm font-medium rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${done ? "text-gray-700" : "text-blue-700 underline underline-offset-2 hover:text-blue-900"} ${busy ? "opacity-60 cursor-wait" : ""}`}
        >
          {busy ? t("resend.busy") : done ? t("resend.queued") : t("resend.button", { count })}
          {/* The visible text always starts the name (2.5.3); the subject tells the messages apart. */}
          <span className="sr-only">{t("resend.message", { subject })}</span>
        </button>
      <FormStatus status={status} error={error} />
    </div>
  )
}

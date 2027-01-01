"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { useRef, useState, useTransition } from "react"
import { flushSync } from "react-dom"
import { useRequestJson } from "@/lib/use-submit"
import { useRouter } from "next/navigation"
import ModalShell from "./ModalShell"

type Props = {
  eventId: string
  hasMessage: boolean
  volunteerCount: number
  lastSentAt: string | null
}

/** How long ago, in the largest unit under a week; null from a week on (the date is shown). */
function ago(iso: string): { unit: "now" | "minutes" | "hours" | "days"; count: number } | null {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return { unit: "now", count: 0 }
  if (minutes < 60) return { unit: "minutes", count: minutes }
  if (minutes < 24 * 60) return { unit: "hours", count: Math.floor(minutes / 60) }
  const days = Math.floor(minutes / (24 * 60))
  return days < 7 ? { unit: "days", count: days } : null
}

export default function SendReminderButton({ eventId, hasMessage, volunteerCount, lastSentAt }: Props) {
  const requestJson = useRequestJson()
  const t = useTranslations("reminders")
  const router = useRouter()
  const last = lastSentAt ? ago(lastSentAt) : null
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // "info": already started less than 5 minutes ago (#1105), a protection, not a failure.
  const [result, setResult] = useState<{ kind: "ok" | "info" | "error"; text: string } | null>(null)
  const [, startTransition] = useTransition()
  // Confirmation of a send-to-many action: focus the safe choice first.
  const cancelRef = useRef<HTMLButtonElement>(null)

  const disabled = volunteerCount === 0

  async function send() {
    if (submitting) return
    setSubmitting(true)
    setResult(null)
    const outcome = await requestJson<{ queued: number }>(() => fetch(`/api/admin/events/${eventId}/send-reminder`, { method: "POST" }), t("manual.failed"))
    setSubmitting(false)
    if (!outcome.ok && outcome.status !== 409) {
      setResult({ kind: "error", text: outcome.error })
      return
    }
    // « Envoyer » disappears with the success (or the « already started » answer): commit first,
    // then park the focus on « Fermer ».
    flushSync(() => setResult(outcome.ok ? { kind: "ok", text: t("queued", { count: outcome.data.queued }) } : { kind: "info", text: outcome.error }))
    cancelRef.current?.focus()
    startTransition(() => router.refresh())
  }

  return (
    <div className="space-y-4">
      {/* Manual reminder */}
      <div className="flex flex-col gap-2">
        <p className="text-xs font-semibold text-gray-700">{t("manual.title")}</p>
        <p className="text-xs text-gray-500 leading-relaxed">
          {t("manual.intro")}
          {!hasMessage && !disabled && (
            <> {t.rich("manual.configure", { link: (chunks) => <a href={`/admin/events/${eventId}/edit`} className="text-blue-600 underline underline-offset-2">{chunks}</a> })}</>
          )}
        </p>
        <button
          type="button"
          onClick={() => { setResult(null); setOpen(true) }}
          disabled={disabled}
          className="self-start bg-blue-600 text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {t("manual.send", { count: volunteerCount })}
        </button>
        {lastSentAt && (
          <span className="text-xs text-gray-500">{t("manual.last", { when: last ? t(`manual.ago.${last.unit}`, { count: last.count }) : dateText(new Date(lastSentAt), currentLocale(), { timeZone: undefined }) })}</span>
        )}
      </div>

      {open && (
        <ModalShell
          title={t("manual.confirm")}
          onClose={() => { if (!submitting) setOpen(false) }}
          panelClassName="max-w-md"
          initialFocusRef={cancelRef}
          describedBy="send-reminder-description"
        >
          <p id="send-reminder-description" className="text-sm text-gray-600 mb-4">
            {t.rich("manual.confirmDetail", { count: volunteerCount, strong: (chunks) => <strong>{chunks}</strong> })}
          </p>
          {!hasMessage && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 mb-4">
              {t.rich("manual.empty", { br: () => <br />, link: (chunks) => <a href={`/admin/events/${eventId}/edit`} className="underline">{chunks}</a> })}
            </div>
          )}
          <div role="status" className={result && result.kind !== "error" ? "bg-gray-50 rounded-lg p-3 text-sm text-gray-700 mb-4" : "sr-only"}>{result && result.kind !== "error" ? result.text : ""}</div>
          <div role="alert" className={result?.kind === "error" ? "bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-800 mb-4" : "sr-only"}>{result?.kind === "error" ? result.text : ""}</div>
          <div className="flex justify-end gap-2">
            <button
              ref={cancelRef}
              type="button"
              onClick={() => { if (!submitting) setOpen(false) }}
              aria-disabled={submitting || undefined}
              className="text-sm px-4 py-2 text-gray-600 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
            >
              {result && result.kind !== "error" ? t("manual.close") : t("manual.cancel")}
            </button>
            {(!result || result.kind === "error") && (
              <button
                type="button"
                onClick={send}
                aria-disabled={submitting || undefined}
                className="bg-blue-600 text-white text-sm px-4 py-2 rounded-full font-medium hover:bg-blue-700 aria-disabled:cursor-wait transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
              >
                {submitting ? t("manual.sending") : result ? t("manual.retry") : t("manual.sendButton")}
              </button>
            )}
            {/* The label change of the focused button isn't reliably voiced: say it once, politely. */}
            <span role="status" className="sr-only">{submitting ? t("manual.sendingStatus") : ""}</span>
          </div>
        </ModalShell>
      )}
    </div>
  )
}

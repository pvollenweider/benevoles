"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { replyText } from "@/i18n/reply"
import { useState } from "react"
import type { CancelContact } from "@/lib/cancel-deadline"
import type { StoppableSeries } from "@/lib/registration-series-copy"
import { seriesSlotText, seriesStopLabelText } from "@/lib/series-texts"
import { useRhythm } from "@/components/public/useRhythm"
import { requireTokenPath } from "@/lib/token-path"

/**
 * The stop of a series of dates (#1921): its button, and the confirmation that says exactly what
 * happens. Shared by the series card of « Mes inscriptions » and the page of a cancelled
 * registration's link. The page holds which confirmation is open and moves the focus.
 */

export const seriesStopTriggerId = (seriesId: string) => `series-stop-${seriesId}`
export const seriesStopKeepId = (seriesId: string) => `series-stop-keep-${seriesId}`

export type StopResult = { cancelled: number; kept: string[] }

export default function SeriesStop({ token, series, open, onOpen, onKeep, onStopped, text, cancelsDates = false, contacts = [], cancelledLink = false }: {
  token: string
  series: StoppableSeries
  open: boolean
  onOpen: () => void
  onKeep: () => void
  onStopped: (result: StopResult) => void
  /** What the stop does, said in the confirmation. */
  text: string
  /** Whether dates are cancelled along with it, which the confirming button says. */
  cancelsDates?: boolean
  /** Whom to tell for the dates it is too late to cancel online (#946). */
  contacts?: CancelContact[]
  /**
   * Through a cancelled registration's link: a 404 then also means that a new date came in, so
   * the server's « déjà annulée » would wrongly read as « it is over ».
   */
  cancelledLink?: boolean
}) {
  const t = useTranslations("series")
  const tReplies = useTranslations("replies")
  const tWithdraw = useTranslations("withdrawal")
  const [stopping, setStopping] = useState(false)
  const [stopError, setStopError] = useState("")
  const stopLabel = seriesStopLabelText(series.pattern, t, useRhythm())
  const id = series.id

  async function stop() {
    if (stopping) return
    setStopping(true)
    setStopError("")
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, `/series/${encodeURIComponent(id)}/stop`), { method: "POST" })
      const body = await res.json().catch(() => null)
      if (res.ok) {
        onStopped({ cancelled: body?.cancelled ?? 0, kept: Array.isArray(body?.kept) ? body.kept : [] })
        return
      }
      setStopError((cancelledLink && res.status === 404 ? null : replyText(body, tReplies)?.text) ?? t("stopping.failed"))
    } catch {
      setStopError(t("offline"))
    } finally {
      setStopping(false)
    }
  }

  return (
    <div className="border-t border-gray-200 pt-3">
      <button
        id={seriesStopTriggerId(id)}
        type="button"
        onClick={open ? onKeep : () => { setStopError(""); onOpen() }}
        aria-expanded={open}
        aria-controls={open ? `series-stop-panel-${id}` : undefined}
        className="w-full sm:w-auto text-xs text-red-700 border border-red-300 rounded-lg px-3 py-1.5 text-left transition-colors hover:text-red-800 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        {stopLabel}<span className="sr-only"> {seriesSlotText(series, t)}</span>
      </button>
      {open && (
        <div
          id={`series-stop-panel-${id}`}
          role="alertdialog"
          aria-labelledby={`series-stop-title-${id}`}
          aria-describedby={`series-stop-desc-${id}`}
          onKeyDown={(e) => { if (e.key === "Escape" && !stopping) { e.preventDefault(); onKeep() } }}
          className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2"
        >
          <p id={`series-stop-title-${id}`} className="text-sm font-medium text-red-800">{t.rich("stopping.title", { action: stopLabel, slot: seriesSlotText(series, t), hidden: (text) => <span className="sr-only">{text}</span> })}</p>
          <p id={`series-stop-desc-${id}`} className="text-xs text-red-800">{text}</p>
          {contacts.length > 0 && (
            <div className="text-xs text-red-800">
              <p>{tWithdraw("contacts.intro")}</p>
              <ul className="mt-1 space-y-0.5">
                {contacts.map((c) => (
                  <li key={c.label}>
                    {tWithdraw.rich("contacts.line", {
                      label: c.label,
                      text: c.text,
                      value: (value) => c.href
                        ? <a href={c.href} className="inline-block py-1 font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{value}</a>
                        : <span className="font-medium">{value}</span>,
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            <button
              type="button"
              onClick={stop}
              aria-disabled={stopping || undefined}
              aria-busy={stopping || undefined}
              className="sm:flex-1 bg-red-700 text-white rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            >
              {cancelsDates ? t("stopping.confirmDates") : t("stopping.confirm")}
            </button>
            <button
              id={seriesStopKeepId(id)}
              type="button"
              onClick={() => { if (!stopping) onKeep() }}
              aria-disabled={stopping || undefined}
              className="sm:flex-1 border border-gray-200 bg-white text-gray-700 rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-gray-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {t("stopping.keep")}
            </button>
          </div>
          {stopping && <p className="text-xs text-red-800">{t("sending")}</p>}
          <p role="alert" className={stopError ? "text-xs text-red-800" : "sr-only"}>{stopError}</p>
        </div>
      )}
    </div>
  )
}

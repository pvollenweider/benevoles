"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useLayoutEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { announce } from "@/lib/announce"
import SeriesPanel, { type SeriesCreated } from "@/components/public/SeriesPanel"
import type { AdminSeriesItem, AdminSeriesOffer, AdminSeriesView } from "@/lib/registration-series-admin"
import {
  adminCommitText, adminCreatedMessage, adminOfferLine, adminOfferTitle, adminPreviewText, adminRemoveAheadLabel,
  adminSeriesActionLabel, adminSeriesLine, adminSlotHint, adminStopConfirmLabel, adminStoppedMessage, adminStopText,
} from "@/lib/registration-series-admin-copy"
import { useRhythm } from "@/components/public/useRhythm"

/**
 * « Séries » on the registrations page (#1921): who holds a usual slot (with « Arrêter la série »),
 * and, behind a disclosure, who holds a date of one and could follow it all (« Inscrire chaque
 * mardi », the volunteer's own panel with the organiser's route and words). One panel open at a
 * time. Results go to the section's one polite status line, then focus to the object it concerns.
 */

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const HEADING_ID = "series-section-title"
const stopTriggerId = (id: string) => `series-stop-trigger-${id}`
const offerTriggerId = (id: string) => `series-offer-trigger-${id}`

type Open = { kind: "stop"; id: string } | { kind: "offer"; id: string } | null

export default function AdminSeriesSection({ eventId, initial }: { eventId: string; initial: AdminSeriesView }) {
  const tRequest = useTranslations("requestErrors")
  const t = useTranslations("organiserSeries")
  const rhythm = useRhythm()
  const router = useRouter()
  const [view, setView] = useState(initial)
  const [open, setOpen] = useState<Open>(null)
  const [offersShown, setOffersShown] = useState(false)
  const [statusText, setStatusText] = useState("")
  // A new object per request: the same target asked twice still moves focus.
  const [focusRequest, setFocusRequest] = useState<{ target: string } | null>(null)

  // Focus moved once React committed the render it goes with (an item removed, a panel closed).
  useLayoutEffect(() => {
    if (!focusRequest) return
    const el = document.getElementById(focusRequest.target) ?? document.getElementById(HEADING_ID)
    el?.focus()
  }, [focusRequest])

  async function reload(): Promise<AdminSeriesView | null> {
    try {
      const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/series`)
      if (!res.ok) return null
      const next = (await res.json()) as AdminSeriesView
      setView(next)
      // The registrations list below reads its rows from the page: fetched again.
      router.refresh()
      return next
    } catch {
      return null
    }
  }

  function closeTo(target: string) {
    setOpen(null)
    setFocusRequest({ target })
  }

  async function stopped(item: AdminSeriesItem, result: { removed: number; kept: number }) {
    const index = view.series.findIndex((s) => s.id === item.id)
    const next = await reload()
    const list = (next ?? view).series.filter((s) => s.id !== item.id)
    if (!next) setView((v) => ({ ...v, series: v.series.filter((s) => s.id !== item.id) }))
    setOpen(null)
    // The next item's button, else the one before, else the heading.
    const neighbour = list[index] ?? list[index - 1]
    setFocusRequest({ target: neighbour ? stopTriggerId(neighbour.id) : HEADING_ID })
    announce(setStatusText, adminStoppedMessage(t, item.person, result))
  }

  async function created(offer: AdminSeriesOffer, made: SeriesCreated & { closed?: boolean }) {
    await reload()
    setOpen(null)
    setFocusRequest({ target: stopTriggerId(made.seriesId) })
    announce(setStatusText, adminCreatedMessage(t, offer.person, made.produced, made.closed === true))
  }

  const offers = view.offers
  return (
    <section aria-labelledby={HEADING_ID} className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
      <div>
        <h2 id={HEADING_ID} tabIndex={-1} className="text-base font-semibold text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("title")}</h2>
        <p className="text-sm text-gray-700">{t("intro")}</p>
      </div>
      <p role="status" className={statusText ? "rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900" : "sr-only"}>{statusText}</p>

      {view.series.length === 0
        ? <p className="text-sm text-gray-700">{t("none")}</p>
        : (
          <ul className="divide-y divide-gray-100">
            {view.series.map((s) => (
              <li key={s.id} className="py-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-gray-900">{adminSeriesLine(t, rhythm, s)}</p>
                  <button
                    id={stopTriggerId(s.id)}
                    type="button"
                    aria-expanded={open?.kind === "stop" && open.id === s.id}
                    aria-controls={open?.kind === "stop" && open.id === s.id ? `series-stop-${s.id}` : undefined}
                    onClick={() => setOpen(open?.kind === "stop" && open.id === s.id ? null : { kind: "stop", id: s.id })}
                    className={`shrink-0 min-h-11 sm:min-h-8 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 ${focusRing}`}
                  >
                    {t.rich("stop.button", { name: adminSlotHint(t, rhythm, s), span: (chunks) => <span className="sr-only">{chunks}</span> })}
                  </button>
                </div>
                {open?.kind === "stop" && open.id === s.id && (
                  <StopPanel eventId={eventId} item={s} onCancel={() => closeTo(stopTriggerId(s.id))} onStopped={(r) => stopped(s, r)} />
                )}
              </li>
            ))}
          </ul>
        )}

      {view.closed
        ? <p className="text-sm text-gray-700">{t("closed")}</p>
        : offers.length > 0 && (
          <div>
            <button
              type="button"
              aria-expanded={offersShown}
              aria-controls="series-offers"
              onClick={() => setOffersShown((v) => !v)}
              className={`text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded py-1 ${focusRing}`}
            >
              {t("add.title", { count: offers.length })}
            </button>
            {offersShown && (
              <div id="series-offers" className="mt-2 space-y-2">
                <p className="text-xs text-gray-700">{t("add.hint")}</p>
                {view.offersCapped && <p className="text-xs text-gray-700">{t("add.firstOnly")}</p>}
                <ul className="divide-y divide-gray-100">
                  {offers.map((o) => {
                    const isOpen = open?.kind === "offer" && open.id === o.registrationId
                    return (
                      <li key={o.registrationId} className="py-2">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-sm text-gray-900">{adminOfferLine(t, rhythm, o)}</p>
                          <button
                            id={offerTriggerId(o.registrationId)}
                            type="button"
                            aria-expanded={isOpen}
                            aria-controls={isOpen ? `series-offer-${o.registrationId}` : undefined}
                            onClick={() => setOpen(isOpen ? null : { kind: "offer", id: o.registrationId })}
                            className={`shrink-0 min-h-11 sm:min-h-8 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50 ${focusRing}`}
                          >
                            {adminSeriesActionLabel(t, rhythm, o.pattern)}<span className="sr-only">{adminSlotHint(t, rhythm, o)}</span>
                          </button>
                        </div>
                        {isOpen && (
                          <SeriesPanel
                            offer={o}
                            endpoint={`/api/admin/events/${encodeURIComponent(eventId)}/series`}
                            texts={{
                              title: adminOfferTitle(t, rhythm, o),
                              commit: (until) => adminCommitText(t, rhythm, o, until),
                              preview: (counts) => adminPreviewText(t, counts),
                              confirm: adminSeriesActionLabel(t, rhythm, o.pattern),
                              calculating: t("add.counting"),
                              toTheEnd: (day) => t("add.toEnd", { date: day }),
                              chooseEnd: t("add.otherEnd"),
                              lastDate: t("add.lastDate"),
                              range: (a, b) => t("add.range", { from: a, until: b }),
                              backToEnd: t("add.backToEnd"),
                              notNow: t("add.notNow"),
                              sending: t("sending"),
                              later: t("add.later"),
                              saveFailed: t("add.failed"),
                              offline: tRequest("network"),
                              previewFailed: t("add.countFailed"),
                              outOfRange: (a, b) => t("add.outside", { from: a, until: b }),
                            }}
                            onClose={() => closeTo(offerTriggerId(o.registrationId))}
                            onCreated={(made) => created(o, made)}
                          />
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
    </section>
  )
}

/** The stop confirmation, under its item: non-modal, its title focused, Escape gives focus back. */
function StopPanel({ eventId, item, onCancel, onStopped }: {
  eventId: string
  item: AdminSeriesItem
  onCancel: () => void
  onStopped: (result: { removed: number; kept: number }) => void
}) {
  const tRequest = useTranslations("requestErrors")
  const t = useTranslations("organiserSeries")
  const id = `series-stop-${item.id}`
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [removeAhead, setRemoveAhead] = useState(false)
  const [sending, setSending] = useState(false)
  const [alertText, setAlertText] = useState("")
  useLayoutEffect(() => { titleRef.current?.focus() }, [])

  async function confirm() {
    if (sending) return
    setSending(true)
    let message = t("stop.failed")
    try {
      const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/series/${encodeURIComponent(item.id)}/stop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ removeAhead: removeAhead && item.removable > 0 }),
      })
      const body = await res.json().catch(() => null)
      if (res.ok && body?.kind === "stopped") {
        onStopped({ removed: body.removed, kept: body.kept })
        return
      }
      if (typeof body?.error === "string") message = body.error
    } catch {
      message = tRequest("network")
    }
    setSending(false)
    announce(setAlertText, message)
  }

  return (
    <div
      id={id}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onKeyDown={(e) => { if (e.key === "Escape" && !sending) { e.preventDefault(); onCancel() } }}
      className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3 space-y-3 text-sm text-gray-900"
    >
      <h3 id={`${id}-title`} ref={titleRef} tabIndex={-1} className="font-semibold rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("stop.title", { name: item.person })}</h3>
      <p id={`${id}-text`}>{adminStopText(t, item, removeAhead)}</p>
      {item.removable > 0 && (
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={removeAhead} onChange={(e) => setRemoveAhead(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-500" />
          <span>{adminRemoveAheadLabel(t, item.removable)}</span>
        </label>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={confirm}
          aria-disabled={sending || undefined}
          aria-busy={sending || undefined}
          className={`min-h-11 sm:min-h-8 rounded-lg bg-red-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-800 aria-disabled:opacity-50 ${focusRing}`}
        >
          {adminStopConfirmLabel(t, removeAhead, item.removable)}
        </button>
        <button
          type="button"
          onClick={() => { if (!sending) onCancel() }}
          aria-disabled={sending || undefined}
          className={`min-h-11 sm:min-h-8 rounded-lg border border-gray-300 bg-white px-4 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 aria-disabled:opacity-50 ${focusRing}`}
        >
          {t("stop.cancel")}
        </button>
      </div>
      {sending && <p className="text-xs text-gray-800">{t("sending")}</p>}
      <p role="alert" className={alertText ? "text-xs text-red-800" : "sr-only"}>{alertText}</p>
    </div>
  )
}

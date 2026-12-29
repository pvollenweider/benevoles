"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useLayoutEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { announce } from "@/lib/announce"
import SeriesPanel, { type SeriesCreated } from "@/components/public/SeriesPanel"
import type { AdminSeriesItem, AdminSeriesOffer, AdminSeriesView } from "@/lib/registration-series-admin"
import {
  adminCommitText, adminCreatedMessage, adminOfferLine, adminOfferTitle, adminPreviewText, adminRemoveAheadLabel,
  adminSeriesActionLabel, adminSeriesLine, adminSlotHint, adminStopConfirmLabel, adminStoppedMessage, adminStopText,
} from "@/lib/registration-series-admin-copy"
import { NETWORK_ERROR } from "@/lib/use-submit"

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
    announce(setStatusText, adminStoppedMessage(item.person, result))
  }

  async function created(offer: AdminSeriesOffer, made: SeriesCreated & { closed?: boolean }) {
    await reload()
    setOpen(null)
    setFocusRequest({ target: stopTriggerId(made.seriesId) })
    announce(setStatusText, adminCreatedMessage(offer.person, made.produced, made.closed === true))
  }

  const offers = view.offers
  return (
    <section aria-labelledby={HEADING_ID} className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
      <div>
        <h2 id={HEADING_ID} tabIndex={-1} className="text-base font-semibold text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Séries</h2>
        <p className="text-sm text-gray-700">Les personnes inscrites à toutes les dates d&apos;un créneau qui revient. Leurs nouvelles dates s&apos;ajoutent toutes seules.</p>
      </div>
      <p role="status" className={statusText ? "rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900" : "sr-only"}>{statusText}</p>

      {view.series.length === 0
        ? <p className="text-sm text-gray-700">Aucune série pour l&apos;instant.</p>
        : (
          <ul className="divide-y divide-gray-100">
            {view.series.map((s) => (
              <li key={s.id} className="py-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-gray-900">{adminSeriesLine(s)}</p>
                  <button
                    id={stopTriggerId(s.id)}
                    type="button"
                    aria-expanded={open?.kind === "stop" && open.id === s.id}
                    aria-controls={open?.kind === "stop" && open.id === s.id ? `series-stop-${s.id}` : undefined}
                    onClick={() => setOpen(open?.kind === "stop" && open.id === s.id ? null : { kind: "stop", id: s.id })}
                    className={`shrink-0 min-h-11 sm:min-h-8 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 ${focusRing}`}
                  >
                    Arrêter la série<span className="sr-only">{adminSlotHint(s)}</span>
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
        ? <p className="text-sm text-gray-700">Les inscriptions de l&apos;événement sont fermées : aucune nouvelle série pour l&apos;instant.</p>
        : offers.length > 0 && (
          <div>
            <button
              type="button"
              aria-expanded={offersShown}
              aria-controls="series-offers"
              onClick={() => setOffersShown((v) => !v)}
              className={`text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded py-1 ${focusRing}`}
            >
              Inscrire quelqu&apos;un à toutes les dates ({offers.length} {offers.length === 1 ? "possible" : "possibles"})
            </button>
            {offersShown && (
              <div id="series-offers" className="mt-2 space-y-2">
                <p className="text-xs text-gray-700">Les personnes déjà inscrites à une date d&apos;un créneau qui revient. Pour quelqu&apos;un d&apos;autre, ajoutez-le d&apos;abord à une date.</p>
                {view.offersCapped && <p className="text-xs text-gray-700">Seules les premières personnes sont listées.</p>}
                <ul className="divide-y divide-gray-100">
                  {offers.map((o) => {
                    const isOpen = open?.kind === "offer" && open.id === o.registrationId
                    return (
                      <li key={o.registrationId} className="py-2">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-sm text-gray-900">{adminOfferLine(o)}</p>
                          <button
                            id={offerTriggerId(o.registrationId)}
                            type="button"
                            aria-expanded={isOpen}
                            aria-controls={isOpen ? `series-offer-${o.registrationId}` : undefined}
                            onClick={() => setOpen(isOpen ? null : { kind: "offer", id: o.registrationId })}
                            className={`shrink-0 min-h-11 sm:min-h-8 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50 ${focusRing}`}
                          >
                            {adminSeriesActionLabel(o.pattern)}<span className="sr-only">{adminSlotHint(o)}</span>
                          </button>
                        </div>
                        {isOpen && (
                          <SeriesPanel
                            offer={o}
                            endpoint={`/api/admin/events/${encodeURIComponent(eventId)}/series`}
                            texts={{
                              title: adminOfferTitle(o),
                              commit: (until) => adminCommitText(o, until),
                              preview: adminPreviewText,
                              confirm: adminSeriesActionLabel(o.pattern),
                              calculating: "Calcul des dates…",
                              toTheEnd: (day) => `Jusqu'à la fin, le ${day}.`,
                              chooseEnd: "Choisir une autre date de fin",
                              lastDate: "Dernière date",
                              range: (a, b) => `Entre le ${a} et le ${b}.`,
                              backToEnd: "Revenir à la fin des créneaux",
                              notNow: "Pas maintenant",
                              sending: "Envoi en cours…",
                              later: "Les dates suivantes s'ajouteront quand elles ouvrent ; un email dit à la personne lesquelles.",
                              saveFailed: "La série n'a pas pu être enregistrée. Réessayez.",
                              offline: NETWORK_ERROR,
                              previewFailed: "Les dates n'ont pas pu être calculées. Réessayez en rouvrant ce panneau.",
                              outOfRange: (a, b) => `Choisissez une date entre le ${a} et le ${b}.`,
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
  const id = `series-stop-${item.id}`
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [removeAhead, setRemoveAhead] = useState(false)
  const [sending, setSending] = useState(false)
  const [alertText, setAlertText] = useState("")
  useLayoutEffect(() => { titleRef.current?.focus() }, [])

  async function confirm() {
    if (sending) return
    setSending(true)
    let message = "La série n'a pas pu être arrêtée. Réessayez."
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
      message = NETWORK_ERROR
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
      <h3 id={`${id}-title`} ref={titleRef} tabIndex={-1} className="font-semibold rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Arrêter la série de {item.person} ?</h3>
      <p id={`${id}-text`}>{adminStopText(item, removeAhead)}</p>
      {item.removable > 0 && (
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={removeAhead} onChange={(e) => setRemoveAhead(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-500" />
          <span>{adminRemoveAheadLabel(item.removable)}</span>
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
          {adminStopConfirmLabel(removeAhead, item.removable)}
        </button>
        <button
          type="button"
          onClick={() => { if (!sending) onCancel() }}
          aria-disabled={sending || undefined}
          className={`min-h-11 sm:min-h-8 rounded-lg border border-gray-300 bg-white px-4 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 aria-disabled:opacity-50 ${focusRing}`}
        >
          Annuler
        </button>
      </div>
      {sending && <p className="text-xs text-gray-800">Envoi en cours…</p>}
      <p role="alert" className={alertText ? "text-xs text-red-800" : "sr-only"}>{alertText}</p>
    </div>
  )
}

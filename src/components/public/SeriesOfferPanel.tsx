"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { announce } from "@/lib/announce"
import { requireTokenPath } from "@/lib/token-path"
import { seriesArrivalIntro } from "@/lib/series-arrival"
import {
  SERIES_LATER_TEXT, seriesActionLabel, seriesCommitText, seriesConfirmLabel, seriesPreviewText, seriesUntil,
  type PreviewCounts, type SeriesOffer,
} from "@/lib/registration-series-copy"

/**
 * Sign-up to every date of a repeated slot from « Mes inscriptions » (#1921): a non-modal panel
 * under the card of the slot's next date. It says what the confirmation does, what the dates
 * already open hold (asked from the server, nothing written), lets the person stop earlier than
 * the rule, then signs them up. Focus: on the heading at opening; Escape and « Pas maintenant »
 * give it back to the trigger (the page's job, onClose).
 */

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const inputCls = "w-full border border-gray-500 rounded-xl px-3 py-2.5 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"

export type SeriesCreated = { seriesId: string; produced: { registered: number; waiting: number; requested: number; refused: number } }

export const seriesPanelId = (registrationId: string) => `series-offer-${registrationId}`

/** The organiser's variant (#1921): its own route and words, the same panel. */
export type SeriesPanelTexts = {
  title: string
  commit: (until: string) => string
  preview: (c: PreviewCounts) => string
  confirm: string
  later: string
  saveFailed?: string
  offline?: string
  previewFailed?: string
  /** « Choisissez une date entre le … et le … » */
  endRange?: (from: string, to: string) => string
}

export default function SeriesOfferPanel({ token, offer, endpoint, texts, arrival = false, focusOnMount = true, onClose, onCreated }: {
  token: string
  offer: Pick<SeriesOffer, "registrationId" | "pattern" | "roleName" | "startTime" | "endTime" | "firstDay" | "ruleUntil">
  /** Where the preview and the confirmation go; the personal link's route by default. */
  endpoint?: string
  texts?: SeriesPanelTexts
  /** Opened by the link of the email « Confirme : venir … » (#1921): says why, and is scrolled to. */
  arrival?: boolean
  /** False when the page opened it while the person was already doing something else. */
  focusOnMount?: boolean
  onClose: () => void
  onCreated: (created: SeriesCreated) => void
}) {
  const id = seriesPanelId(offer.registrationId)
  const url = endpoint ?? requireTokenPath("/api/public/registrations", token, "/series")
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [customEnd, setCustomEnd] = useState(false)
  const [untilDay, setUntilDay] = useState("")
  const [preview, setPreview] = useState<PreviewCounts | null>(null)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [sending, setSending] = useState(false)
  const [alertText, setAlertText] = useState("")
  const endInputRef = useRef<HTMLInputElement>(null)

  useLayoutEffect(() => {
    const heading = headingRef.current
    if (!heading || !focusOnMount) return
    if (!arrival) { heading.focus(); return }
    // From the email: focus without the browser's own jump, then one scroll to the panel's top.
    heading.focus({ preventScroll: true })
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    document.getElementById(id)?.scrollIntoView?.({ block: "start", behavior: reduce ? "auto" : "smooth" })
    // Mount only: a later change of these props never moves focus again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A day typed by hand is only valid inside the rule: checked here for the message, again by the server.
  const endInvalid = customEnd && untilDay !== "" && (untilDay < offer.firstDay || untilDay > offer.ruleUntil)
  const effectiveEnd = customEnd && untilDay && !endInvalid ? untilDay : null

  // The preview follows the chosen end, once typing has stopped. It is keyed by the end it was
  // asked for: confirming needs the preview of the end shown, so a stale or failed one blocks it.
  // Only the latest answer lands, checked after its body is read.
  const seq = useRef(0)
  const [previewFor, setPreviewFor] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    const n = ++seq.current
    if (endInvalid) return
    const timer = setTimeout(() => {
      setPreviewFailed(false)
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: offer.registrationId, untilDay: effectiveEnd, preview: true }),
      })
        .then(async (r) => {
          const body = await r.json().catch(() => null)
          if (n !== seq.current) return
          if (r.ok && body?.preview) { setPreview(body.preview); setPreviewFor(effectiveEnd) }
          else setPreviewFailed(true)
        })
        .catch(() => { if (n === seq.current) setPreviewFailed(true) })
    }, effectiveEnd ? 400 : 0)
    return () => clearTimeout(timer)
  }, [url, offer.registrationId, effectiveEnd, endInvalid])
  const previewCurrent = preview !== null && previewFor === effectiveEnd && !endInvalid && !previewFailed

  async function submit() {
    if (sending || !previewCurrent) return
    setSending(true)
    let message = texts?.saveFailed ?? "La série n'a pas pu être enregistrée. Réessaie."
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: offer.registrationId, untilDay: effectiveEnd }),
      })
      const body = await res.json().catch(() => null)
      if (res.ok && body?.seriesId) {
        onCreated(body as SeriesCreated)
        return
      }
      if (typeof body?.error === "string") message = body.error
    } catch {
      message = texts?.offline ?? "Connexion impossible. Vérifie ta connexion et réessaie."
    }
    setSending(false)
    // Focus stays on the button; the alert says why, once.
    announce(setAlertText, message)
  }

  const chooseEndRef = useRef<HTMLButtonElement>(null)
  function closeCustomEnd() {
    setCustomEnd(false)
    setUntilDay("")
    requestAnimationFrame(() => chooseEndRef.current?.focus())
  }
  function openCustomEnd() {
    setCustomEnd(true)
    setUntilDay(offer.ruleUntil)
    requestAnimationFrame(() => endInputRef.current?.focus())
  }

  const label = texts?.title ?? seriesActionLabel(offer.pattern)
  const until = effectiveEnd ?? offer.ruleUntil
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      onKeyDown={(e) => {
        // Escape in the date field belongs to its picker, not to the panel.
        if (e.key === "Escape" && !sending && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); onClose() }
      }}
      className="mt-3 scroll-mt-6 rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-3 text-sm text-gray-900"
    >
      <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="font-semibold rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{label}</h3>
      {arrival && <p>{seriesArrivalIntro(offer.firstDay)}</p>}
      <p>{texts ? texts.commit(until) : seriesCommitText(offer.pattern, offer, until)}</p>

      <div role="status" className="text-gray-800">
        {endInvalid
          ? null
          : previewFailed
            ? <p>{texts?.previewFailed ?? "Les dates n'ont pas pu être calculées. Tu peux réessayer en rouvrant ce panneau."}</p>
            : previewCurrent ? <p>{(texts?.preview ?? seriesPreviewText)(preview!)}</p> : <p>Calcul des dates…</p>}
      </div>
      <p className="text-xs text-gray-700">{texts?.later ?? SERIES_LATER_TEXT}</p>

      {!customEnd ? (
        <p className="text-xs text-gray-700">
          Jusqu&apos;à la fin, le {seriesUntil(offer.ruleUntil)}.{" "}
          <button ref={chooseEndRef} type="button" aria-expanded={false} onClick={openCustomEnd} className={`py-1 font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded ${focusRing}`}>
            Choisir une autre date de fin
          </button>
        </p>
      ) : (
        <div className="space-y-1">
          <label htmlFor={`${id}-until`} className="block text-xs font-medium text-gray-900">Dernière date</label>
          <input
            id={`${id}-until`}
            ref={endInputRef}
            type="date"
            value={untilDay}
            min={offer.firstDay}
            max={offer.ruleUntil}
            onChange={(e) => setUntilDay(e.target.value)}
            aria-invalid={endInvalid || undefined}
            aria-describedby={`${id}-until-hint${endInvalid ? ` ${id}-until-error` : ""}`}
            className={`${inputCls} bg-white sm:max-w-48`}
          />
          <p id={`${id}-until-hint`} className="text-xs text-gray-700">Entre le {seriesUntil(offer.firstDay)} et le {seriesUntil(offer.ruleUntil)}.</p>
          {/* Always mounted, so the message is voiced when it appears while typing. */}
          <p id={`${id}-until-error`} role="alert" className={endInvalid ? "text-xs text-red-800" : "sr-only"}>
            {endInvalid ? (texts?.endRange ?? ((a: string, b: string) => `Choisis une date entre le ${a} et le ${b}.`))(seriesUntil(offer.firstDay), seriesUntil(offer.ruleUntil)) : ""}
          </p>
          <button
            type="button"
            onClick={closeCustomEnd}
            className={`py-1 text-xs font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded ${focusRing}`}
          >
            Revenir à la fin des créneaux
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={submit}
          aria-disabled={sending || !previewCurrent || undefined}
          aria-busy={sending || undefined}
          className={`min-h-11 sm:min-h-8 rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 aria-disabled:opacity-50 ${focusRing}`}
        >
          {texts?.confirm ?? seriesConfirmLabel(offer.pattern)}
        </button>
        <button
          type="button"
          onClick={() => { if (!sending) onClose() }}
          aria-disabled={sending || undefined}
          className={`min-h-11 sm:min-h-8 rounded-lg border border-gray-300 bg-white px-4 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 aria-disabled:opacity-50 ${focusRing}`}
        >
          Pas maintenant
        </button>
      </div>
      {/* Visible only: the result is announced once, by the page or the alert below. */}
      {sending && <p className="text-xs text-gray-800">Envoi en cours…</p>}
      <p role="alert" className={alertText ? "text-xs text-red-800" : "sr-only"}>{alertText}</p>
    </section>
  )
}

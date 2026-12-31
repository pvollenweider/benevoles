"use client"

import { useTranslations } from "next-intl"
import { replyText } from "@/i18n/reply"
import { useLayoutEffect, useRef, useState } from "react"
import { isFocusDropped } from "@/lib/focus-return"
import { requireTokenPath } from "@/lib/token-path"
import { absenceDay } from "@/lib/volunteer-absence-copy"
import type { PageSeries } from "@/lib/registration-series-copy"

type Pending = NonNullable<PageSeries["handover"]>

const button = "min-h-11 rounded-lg px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 aria-disabled:opacity-50"

/**
 * « Passer la série à quelqu'un d'autre » (#1923, lot 5d), inside a series card of the personal
 * page. A plain inline form (not a dialog): an address, then the pending proposal with its
 * withdrawal. Only one of this block and the stop panel is open at a time (`otherOpen`, `onOpen`).
 * Focus: the field when it opens, the opener when it closes, the pending sentence after a send.
 */
export default function SeriesHandoverBlock({ token, series, slotHint, otherOpen, onOpen }: {
  token: string
  series: PageSeries
  /** The sr-only slot of the card's buttons (seriesSlotText). */
  slotHint: string
  /** The stop panel is open: this one closes, without moving the focus. */
  otherOpen: boolean
  /** This one opens: the stop panel closes, without moving the focus. */
  onOpen: () => void
}) {
  const t = useTranslations("series")
  const tReplies = useTranslations("replies")
  const id = series.id
  const ids = {
    opener: `series-handover-${id}`, panel: `series-handover-panel-${id}`, title: `series-handover-title-${id}`,
    field: `series-handover-field-${id}`, hint: `series-handover-hint-${id}`, error: `series-handover-error-${id}`,
    pending: `series-handover-pending-${id}`, alert: `series-handover-alert-${id}`,
  }
  const [pending, setPending] = useState<Pending | null>(series.handover ?? null)
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [fieldError, setFieldError] = useState("")
  // No focus move reads the error (Enter in the field, or the focus is elsewhere): it is an alert. A new number per refusal, so the same words are voiced again.
  const [spokenRefusal, setSpokenRefusal] = useState<number | null>(null)
  const refusals = useRef(0)
  const [alert, setAlert] = useState("")
  const [status, setStatus] = useState("")
  const [busy, setBusy] = useState(false)
  // A fresh object per request, so asking twice for the same target focuses it again.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  const setFocusTo = (target: string) => setFocusRequest({ id: target })
  const [justSent, setJustSent] = useState<boolean | null>(null)

  // A newer page load is the truth (a proposal answered, expired, withdrawn elsewhere): adjusted
  // while rendering, as React recommends for state derived from a prop.
  const [seenHandover, setSeenHandover] = useState(series.handover)
  if (seenHandover !== series.handover) {
    setSeenHandover(series.handover)
    setPending(series.handover ?? null)
    setJustSent(null)
    // The form gives way to the proposal, and does not come back open once it is gone.
    if (series.handover && open) {
      setOpen(false)
      setEmail("")
      setFieldError("")
      setAlert("")
    }
  }
  // The stop panel opened: this form closes; the focus is already there.
  const [seenOther, setSeenOther] = useState(otherOpen)
  if (seenOther !== otherOpen) {
    setSeenOther(otherOpen)
    if (otherOpen) {
      setOpen(false)
      setAlert("")
    }
  }
  useLayoutEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])
  // A reload may swap the form and the pending proposal under the focus: it stays in the block.
  const hadFocus = useRef(false)
  const pendingId = pending?.id
  useLayoutEffect(() => {
    if (hadFocus.current && isFocusDropped(document.activeElement)) document.getElementById(pendingId ? ids.pending : ids.opener)?.focus()
  }, [pendingId, ids.pending, ids.opener])

  // An answer may arrive once the person has moved on: it never takes the focus from elsewhere.
  const block = useRef<HTMLDivElement>(null)
  const focusIsHere = () => isFocusDropped(document.activeElement) || !!block.current?.contains(document.activeElement)
  const focusAfterAnswer = (target: string) => { if (focusIsHere()) setFocusTo(target) }

  function refuseField(message: string) {
    if (!document.getElementById(ids.field)) {
      // The stop panel closed the form meanwhile.
      setAlert(message)
      return
    }
    const read = focusIsHere() && document.activeElement?.id !== ids.field
    setSpokenRefusal(read ? null : ++refusals.current)
    setFieldError(message)
    focusAfterAnswer(ids.field)
  }

  function openForm() {
    onOpen()
    setOpen(true)
    setFieldError("")
    setAlert("")
    setStatus("")
    setFocusTo(ids.field)
  }
  function close() {
    if (busy) return
    setOpen(false)
    setFieldError("")
    setAlert("")
    setFocusTo(ids.opener)
  }

  async function send() {
    if (busy) return
    setFieldError("")
    setAlert("")
    if (!email.trim()) {
      refuseField(t("handover.empty"))
      return
    }
    setBusy(true)
    setStatus(t("sending"))
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, `/series/${encodeURIComponent(id)}/handover`), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim() }),
      })
      const body = await res.json().catch(() => null)
      setStatus("")
      if (res.ok && body?.handover) {
        const expiresDay = String(body.handover.expiresAt ?? "").slice(0, 10)
        setPending({ id: body.handover.id, recipientEmail: body.handover.recipientEmail, status: "open", expiresDay: body.handover.expiresDay ?? expiresDay })
        setJustSent(body.emailQueued !== false)
        setOpen(false)
        setEmail("")
        focusAfterAnswer(ids.pending)
        return
      }
      const message = (res.status !== 500 ? replyText(body, tReplies)?.text : null) ?? t("handover.failed")
      if (body?.code === "nothing_ahead" || body?.code === "exists" || res.status === 404 || res.status === 429) {
        setAlert(message)
      } else {
        refuseField(message)
      }
    } catch {
      setStatus("")
      setAlert(t("offline"))
    } finally {
      setBusy(false)
    }
  }

  async function withdraw() {
    if (busy || !pending) return
    setBusy(true)
    setAlert("")
    setStatus(t("sending"))
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, `/series/${encodeURIComponent(id)}/handover?handover=${encodeURIComponent(pending.id)}`), { method: "DELETE" })
      const body = await res.json().catch(() => null)
      if (res.ok || res.status === 404) {
        // Gone either way: withdrawn now, or answered or expired meanwhile.
        setPending(null)
        setJustSent(null)
        setStatus(res.ok ? t("handover.withdrawn") : (replyText(body, tReplies)?.text ?? t("handover.withdrawn")))
        focusAfterAnswer(ids.opener)
        return
      }
      setStatus("")
      setAlert((res.status !== 500 ? replyText(body, tReplies)?.text : null) ?? t("handover.failed"))
    } catch {
      setStatus("")
      setAlert(t("offline"))
    } finally {
      setBusy(false)
    }
  }

  const describedBy = fieldError ? `${ids.hint} ${ids.error}` : ids.hint

  return (
    <div ref={block} onFocus={() => { hadFocus.current = true }} onBlur={() => { hadFocus.current = false }} className="border-t border-gray-200 pt-3 space-y-2">
      {pending ? (
        <div className="space-y-2">
          <p id={ids.pending} tabIndex={-1} className="text-sm text-gray-900 focus:outline-none">
            {justSent !== null && <>{justSent ? t("handover.sent") : t("handover.notEmailed")} </>}
            {pending.status === "approval"
              ? t("handover.approval", { email: pending.recipientEmail })
              : t("handover.open", { email: pending.recipientEmail, day: absenceDay(pending.expiresDay, new Date().toISOString().slice(0, 10)) })}
          </p>
          <button type="button" onClick={withdraw} aria-disabled={busy || undefined} className={`${button} w-full sm:w-auto border border-gray-300 bg-white text-gray-800 hover:bg-gray-50`}>
            {t("handover.withdraw", { email: pending.recipientEmail })}<span className="sr-only">{slotHint}</span>
          </button>
        </div>
      ) : (
        <>
          <button
            id={ids.opener}
            type="button"
            onClick={open ? close : openForm}
            aria-expanded={open}
            aria-controls={open ? ids.panel : undefined}
            className={`${button} w-full sm:w-auto border border-blue-300 bg-white text-blue-800 hover:bg-blue-50 text-left`}
          >
            {t("handover.title")}<span className="sr-only">{slotHint}</span>
          </button>
          {open && (
            <div
              id={ids.panel}
              role="group"
              aria-labelledby={ids.title}
              onKeyDown={(e) => { if (e.key === "Escape" && !busy) { e.preventDefault(); close() } }}
              className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-2"
            >
              <p id={ids.title} className="text-sm font-medium text-gray-900">{t("handover.title")}</p>
              <p className="text-sm text-gray-800">{t("handover.intro")}</p>
              <form noValidate onSubmit={(e) => { e.preventDefault(); void send() }} className="space-y-2">
                <div>
                  <label htmlFor={ids.field} className="block text-sm font-medium text-gray-900">{t("handover.label")}</label>
                  <input
                    id={ids.field}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    required
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); if (fieldError) setFieldError("") }}
                    aria-invalid={fieldError ? true : undefined}
                    aria-describedby={describedBy}
                    className="mt-1 block w-full min-h-11 rounded-lg border border-gray-500 bg-white px-3 text-base sm:text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 aria-[invalid=true]:border-red-700"
                  />
                  <p id={ids.hint} className="mt-1 text-xs text-gray-700">{t("handover.hint")}</p>
                  {fieldError && <p key={spokenRefusal} id={ids.error} role={spokenRefusal === null ? undefined : "alert"} className="mt-1 text-sm text-red-700">{t("handover.error", { message: fieldError })}</p>}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button type="submit" aria-disabled={busy || undefined} className={`${button} bg-blue-700 text-white hover:bg-blue-800`}>
                    {t("handover.send")}
                  </button>
                  <button type="button" onClick={close} aria-disabled={busy || undefined} className={`${button} border border-gray-300 bg-white text-gray-800 hover:bg-gray-50`}>
                    {t("handover.cancel")}
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
      {/* Always mounted, so that a new text is voiced. */}
      <p id={ids.alert} role="alert" className={alert ? "text-sm text-red-700" : "sr-only"}>{alert && t("handover.error", { message: alert })}</p>
      <p role="status" className={status ? "text-xs text-gray-700" : "sr-only"}>{status}</p>
    </div>
  )
}

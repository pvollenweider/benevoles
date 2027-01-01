"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { colon, currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import ModalShell from "./ModalShell"
import { OPEN_SHIFTS_NOTE_MAX, placesLeftLabel } from "@/lib/open-shifts"
import type { ReplacementShiftView } from "@/lib/replacement-send"

type Props = {
  eventId: string
  /** The shifts a call can go out for, in time order, each with who it would go to. */
  shifts: ReplacementShiftView[]
  /** How many people ticked « Je peux dépanner ». */
  poolSize: number
  initialShiftId?: string
  timeZone: string
}
type DryRun = { shiftId: string; recipients: number; previewName: string; preview: { subject: string; html: string } }

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const linkClass = `font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded ${FOCUS}`

/**
 * « Appeler les remplaçants » (#1927): one shift, one email to everyone who ticked « Je peux
 * dépanner » and can take it; the first to answer has the place. Nobody is ticked one by one: the
 * organiser reads who is written to, who is not and why, then a preview, then sends.
 */
export default function ReplacementCallPanel({ eventId, shifts, poolSize, initialShiftId, timeZone }: Props) {
  const t = useTranslations("callReplacements")
  const tFinder = useTranslations("findVolunteers")
  const router = useRouter()
  const id = useId()
  const [shiftId, setShiftId] = useState(initialShiftId ?? (shifts.length === 1 ? shifts[0].id : ""))
  const [note, setNote] = useState("")
  const [dry, setDry] = useState<DryRun | null>(null)
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState("")
  const [sent, setSent] = useState<{ count: number; outcome: string } | null>(null)
  const [restarts, setRestarts] = useState(0)
  const current = useRef(shiftId)
  const selectRef = useRef<HTMLSelectElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const resultRef = useRef<HTMLHeadingElement>(null)

  const shift = shifts.find((s) => s.id === shiftId) ?? null
  const waitlist = !!shift?.waitlist
  const count = shift?.recipients.length ?? 0
  const canPreview = !!shift && !waitlist && count > 0
  const several = (shift?.placesLeft ?? 1) > 1
  const outcome = shift?.requiresApproval
    ? several
      ? t("outcome.requestSeveral")
      : t("outcome.requestOne")
    : several
      ? t("outcome.placesSeveral", { count: shift?.placesLeft ?? 0 })
      : t("outcome.placeOne")
  const lastCall = shift?.lastCall
    ? t("already", { date: dateText(new Date(shift.lastCall), currentLocale(), { timeZone, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) })
    : ""
  const hint = !shift ? t("shift.needed")
    : waitlist ? t("waitlist")
    : count === 0 ? t("nobodyFits")
    : t("willReceiveHint", { count })

  // Voiced once the choice settles, with the shift's name so two like results are both heard.
  const spoken = shift ? `${shift.label}, ${shift.day}, ${shift.hours}${colon()}${hint} ${lastCall}` : ""
  const [announced, setAnnounced] = useState("")
  useEffect(() => {
    const t = setTimeout(() => setAnnounced(spoken), 500)
    return () => clearTimeout(t)
  }, [spoken])

  // Before ModalShell gives the focus back to a button that is gone.
  useLayoutEffect(() => { if (sent !== null) resultRef.current?.focus() }, [sent])
  useLayoutEffect(() => { if (restarts > 0) selectRef.current?.focus() }, [restarts])

  function choose(value: string) {
    current.current = value
    setShiftId(value)
    setError("")
  }

  const post = (sid: string, dryRun: boolean) => fetch(`/api/admin/events/${eventId}/replacement-call`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shiftId: sid, note: note.trim() || undefined, dryRun }),
  })

  async function preview() {
    if (!canPreview || loading) return
    const asked = shift.id
    setLoading(true)
    setError("")
    try {
      const res = await post(asked, true)
      const d = await res.json().catch(() => null)
      // Another shift chosen meanwhile: this answer is about the previous one.
      if (current.current !== asked) return
      if (!res.ok || !d) {
        setError(typeof d?.error === "string" ? d.error : t("preview.failed"))
        if (res.status === 409) router.refresh()
        return
      }
      setDry({ ...d, shiftId: asked })
    } catch {
      if (current.current === asked) setError(t("preview.offline"))
    } finally {
      setLoading(false)
    }
  }

  async function send() {
    if (sending || !dry) return
    setSending(true)
    try {
      const res = await post(dry.shiftId, false)
      const d = await res.json().catch(() => null)
      setDry(null)
      if (!res.ok) {
        // A refusal names its reason; a server failure may have come after the send.
        setError(typeof d?.error === "string" && res.status < 500 ? t("send.refused", { error: d.error }) : t("send.unsure"))
        if (res.status === 409) router.refresh()
        return
      }
      setSent({ count: typeof d?.sent === "number" ? d.sent : dry.recipients, outcome })
      setNote("")
      router.refresh()
    } catch {
      setDry(null)
      setError(t("send.unsure"))
    } finally {
      setSending(false)
    }
  }

  // A refusal that leaves no open shift must stay readable.
  if (shifts.length === 0 && sent === null && !error) return null
  const byDay = new Map<string, ReplacementShiftView[]>()
  for (const s of shifts) byDay.set(s.day, [...(byDay.get(s.day) ?? []), s])

  return (
    <section aria-labelledby={`${id}-title`} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
      <h2 id={`${id}-title`} className="text-base font-semibold text-gray-900">{t("title")}</h2>
      {sent !== null ? (
        <>
          <h3 ref={resultRef} tabIndex={-1} className="font-semibold text-gray-900 focus:outline-none">{t("sent.title", { count: sent.count })}</h3>
          <p className="text-sm text-gray-700">{t("sent.follow", { outcome: sent.outcome })}</p>
          <p className="text-sm flex flex-wrap gap-x-4 gap-y-2">
            <Link href={`/admin/events/${eventId}/message`} className={linkClass}>{t("sent.messages")}</Link>
            {shifts.length > 0 && <button type="button" onClick={() => { setSent(null); choose(""); setRestarts((n) => n + 1) }} className={linkClass}>{t("sent.again")}</button>}
          </p>
        </>
      ) : poolSize === 0 ? (
        <p className="text-sm text-gray-700">{t("nobody")}</p>
      ) : (
        <>
          <p className="text-sm text-gray-700">{t("intro", { outcome })}</p>
          <p role="status" aria-atomic="true" className="sr-only">{announced}</p>
          <div>
            <label htmlFor={`${id}-shift`} className="block text-sm font-medium text-gray-700 mb-1">{t("shift.title")}</label>
            <select id={`${id}-shift`} ref={selectRef} value={shift ? shiftId : ""} onChange={(e) => choose(e.target.value)} className="input w-full">
              <option value="">{t("shift.choose")}</option>
              {[...byDay].map(([day, list]) => (
                <optgroup key={day} label={day}>
                  {list.map((s) => <option key={s.id} value={s.id}>{s.label}, {s.shortDay}, {s.hours}, {placesLeftLabel(tFinder, s.placesLeft)}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          {lastCall && <p id={`${id}-last`} className="text-sm text-gray-900">{lastCall}</p>}
          {shift && !waitlist && (
            <>
              {count > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{t("willReceive", { count })}</h3>
                  <ul role="list" className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-800">
                    {shift.recipients.map((m) => <li key={m.id}>{m.name}</li>)}
                  </ul>
                </div>
              )}
              {shift.leftOut.length > 0 && (
                <details key={`${shiftId}-${count === 0}`} open={count === 0} className="text-sm text-gray-700">
                  <summary className={`min-h-11 py-2 cursor-pointer font-medium text-gray-900 rounded ${FOCUS}`}>{t("leftOut", { count: shift.leftOut.length })}</summary>
                  <ul role="list" className="space-y-0.5">
                    {shift.leftOut.map(({ id: person, name, reason }) => <li key={person}>{t("leftOutPerson", { name, reason: t(`reasons.${reason}`) })}</li>)}
                  </ul>
                </details>
              )}
            </>
          )}
          <div>
            <label htmlFor={`${id}-note`} className="block text-sm font-medium text-gray-700 mb-1">{t("note")}</label>
            <textarea id={`${id}-note`} rows={2} value={note} maxLength={OPEN_SHIFTS_NOTE_MAX} onChange={(e) => setNote(e.target.value)} className="input w-full" />
          </div>
          {error && <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={preview}
              aria-disabled={!canPreview || loading || undefined}
              aria-describedby={lastCall ? `${id}-hint ${id}-last` : `${id}-hint`}
              className={`min-h-11 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed ${FOCUS}`}
            >
              {loading ? t("preview.preparing") : t("preview.open")}
            </button>
            <span role="status" className="sr-only">{loading ? t("preview.preparing") : ""}</span>
            <p id={`${id}-hint`} className="min-w-0 text-sm text-gray-700">{hint}{waitlist && <> <Link href={`/admin/events/${eventId}/registrations`} className={linkClass}>{t("registrations")}</Link></>}</p>
          </div>
        </>
      )}

      {dry && (
        <ModalShell title={t("preview.title")} onClose={() => { if (!sending) setDry(null) }} panelClassName="max-w-2xl" closeOnBackdrop={false} initialFocusRef={cancelRef} describedBy={`${id}-confirm`} busy={sending}>
          <div className="space-y-3" aria-busy={sending}>
            <p className="text-sm text-gray-700">{t("preview.asReceived", { name: dry.previewName })}</p>
            <p className="text-sm"><span className="font-medium">{t("preview.subject")}</span> {dry.preview.subject}</p>
            <iframe title={t("preview.content")} sandbox="" srcDoc={dry.preview.html} className="w-full h-[50vh] max-h-[28rem] border border-gray-200 rounded-lg bg-white" />
            <p id={`${id}-confirm`} className="text-sm text-gray-800">
              {t.rich("preview.recipients", { count: dry.recipients, strong: (chunks) => <strong>{chunks}</strong> })}{dry.recipients !== count && t("preview.changed")}. {lastCall && `${lastCall} `}{t("preview.final", { outcome })}
            </p>
            <div className="flex flex-wrap gap-3 justify-end">
              <button ref={cancelRef} type="button" aria-disabled={sending || undefined} onClick={() => { if (!sending) setDry(null) }} className={`min-h-11 text-sm text-gray-700 px-3 py-2 rounded hover:text-gray-900 ${FOCUS}`}>{t("preview.back")}</button>
              <button type="button" aria-disabled={sending || undefined} onClick={send} className={`min-h-11 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 aria-disabled:opacity-50 ${FOCUS}`}>{sending ? t("send.sending") : t("send.button", { count: dry.recipients })}</button>
            </div>
          </div>
        </ModalShell>
      )}
    </section>
  )
}

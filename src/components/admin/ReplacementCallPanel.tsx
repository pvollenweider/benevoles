"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import ModalShell from "./ModalShell"
import { OPEN_SHIFTS_NOTE_MAX, placesLeftLabel } from "@/lib/open-shifts"
import { LEFT_OUT_TEXTS, type ReplacementShiftView } from "@/lib/replacement-send"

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
const people = (n: number) => `${n} personne${n > 1 ? "s" : ""}`

/**
 * « Appeler les remplaçants » (#1927): one shift, one email to everyone who ticked « Je peux
 * dépanner » and can take it; the first to answer has the place. Nobody is ticked one by one: the
 * organiser reads who is written to, who is not and why, then a preview, then sends.
 */
export default function ReplacementCallPanel({ eventId, shifts, poolSize, initialShiftId, timeZone }: Props) {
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
      ? "Les premières personnes qui répondent passent en premier, puis vous acceptez ou refusez leur demande."
      : "La première personne qui répond passe en premier, puis vous acceptez ou refusez sa demande."
    : several
      ? `Les premières personnes qui répondent prennent les ${shift?.placesLeft} places libres.`
      : "La première personne qui répond prend la place."
  const lastCall = shift?.lastCall
    ? `Un appel a déjà été envoyé pour ce créneau le ${new Date(shift.lastCall).toLocaleString("fr-FR", { timeZone, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.`
    : ""
  const hint = !shift ? "Choisissez un créneau."
    : waitlist ? "Des personnes sont en liste d'attente sur ce créneau : la place leur revient d'abord, aucun appel ne part."
    : count === 0 ? "Aucune des personnes qui peuvent dépanner ne peut prendre ce créneau."
    : `${people(count)} ${count > 1 ? "recevront" : "recevra"} l'appel.`

  // Voiced once the choice settles, with the shift's name so two like results are both heard.
  const spoken = shift ? `${shift.label}, ${shift.day}, ${shift.hours} : ${hint} ${lastCall}` : ""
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
        setError(typeof d?.error === "string" ? d.error : "L'aperçu n'a pas pu être préparé.")
        if (res.status === 409) router.refresh()
        return
      }
      setDry({ ...d, shiftId: asked })
    } catch {
      if (current.current === asked) setError("L'aperçu n'a pas pu être préparé. Vérifiez votre connexion et réessayez.")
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
        setError(typeof d?.error === "string" && res.status < 500 ? `${d.error} Aucun email n'est parti.` : "Impossible de savoir si l'appel est parti. Vérifiez les messages envoyés avant de réessayer.")
        if (res.status === 409) router.refresh()
        return
      }
      setSent({ count: typeof d?.sent === "number" ? d.sent : dry.recipients, outcome })
      setNote("")
      router.refresh()
    } catch {
      setDry(null)
      setError("Impossible de savoir si l'appel est parti. Vérifiez les messages envoyés avant de réessayer.")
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
      <h2 id={`${id}-title`} className="text-base font-semibold text-gray-900">Appeler les remplaçants</h2>
      {sent !== null ? (
        <>
          <h3 ref={resultRef} tabIndex={-1} className="font-semibold text-gray-900 focus:outline-none">Appel envoyé à {people(sent.count)}</h3>
          <p className="text-sm text-gray-700">{sent.outcome} Vous suivez les réponses dans les inscriptions. Si personne ne répond, c&apos;est à vous de trouver quelqu&apos;un.</p>
          <p className="text-sm flex flex-wrap gap-x-4 gap-y-2">
            <Link href={`/admin/events/${eventId}/message`} className={linkClass}>Voir les messages envoyés</Link>
            {shifts.length > 0 && <button type="button" onClick={() => { setSent(null); choose(""); setRestarts((n) => n + 1) }} className={linkClass}>Appeler pour un autre créneau</button>}
          </p>
        </>
      ) : poolSize === 0 ? (
        <p className="text-sm text-gray-700">Personne n&apos;a encore coché «&nbsp;Je peux dépanner&nbsp;». Les bénévoles inscrits à cet événement trouvent cette case sur leur page «&nbsp;Mes inscriptions&nbsp;».</p>
      ) : (
        <>
          <p className="text-sm text-gray-700">Seules les personnes qui ont coché «&nbsp;Je peux dépanner&nbsp;» reçoivent l&apos;email. {outcome} Vous restez responsable de trouver quelqu&apos;un.</p>
          <p role="status" aria-atomic="true" className="sr-only">{announced}</p>
          <div>
            <label htmlFor={`${id}-shift`} className="block text-sm font-medium text-gray-700 mb-1">Créneau à compléter</label>
            <select id={`${id}-shift`} ref={selectRef} value={shift ? shiftId : ""} onChange={(e) => choose(e.target.value)} className="input w-full">
              <option value="">Choisissez un créneau</option>
              {[...byDay].map(([day, list]) => (
                <optgroup key={day} label={day}>
                  {list.map((s) => <option key={s.id} value={s.id}>{s.label}, {s.shortDay}, {s.hours}, {placesLeftLabel(s.placesLeft)}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          {lastCall && <p id={`${id}-last`} className="text-sm text-gray-900">{lastCall}</p>}
          {shift && !waitlist && (
            <>
              {count > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{count > 1 ? "Recevront" : "Recevra"} l&apos;appel ({count})</h3>
                  <ul role="list" className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-800">
                    {shift.recipients.map((m) => <li key={m.id}>{m.name}</li>)}
                  </ul>
                </div>
              )}
              {shift.leftOut.length > 0 && (
                <details key={`${shiftId}-${count === 0}`} open={count === 0} className="text-sm text-gray-700">
                  <summary className={`min-h-11 py-2 cursor-pointer font-medium text-gray-900 rounded ${FOCUS}`}>{shift.leftOut.length > 1 ? `${shift.leftOut.length} personnes ne le recevront pas` : "1 personne ne le recevra pas"}</summary>
                  <ul role="list" className="space-y-0.5">
                    {shift.leftOut.map(({ id: person, name, reason }) => <li key={person}>{name}&nbsp;: {LEFT_OUT_TEXTS[reason]}</li>)}
                  </ul>
                </details>
              )}
            </>
          )}
          <div>
            <label htmlFor={`${id}-note`} className="block text-sm font-medium text-gray-700 mb-1">Un mot pour accompagner l&apos;appel (facultatif)</label>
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
              {loading ? "Préparation de l'aperçu…" : "Voir l'aperçu de l'appel"}
            </button>
            <span role="status" className="sr-only">{loading ? "Préparation de l'aperçu…" : ""}</span>
            <p id={`${id}-hint`} className="min-w-0 text-sm text-gray-700">{hint}{waitlist && <> <Link href={`/admin/events/${eventId}/registrations`} className={linkClass}>Voir les inscriptions</Link></>}</p>
          </div>
        </>
      )}

      {dry && (
        <ModalShell title="Aperçu de l'appel" onClose={() => { if (!sending) setDry(null) }} panelClassName="max-w-2xl" closeOnBackdrop={false} initialFocusRef={cancelRef} describedBy={`${id}-confirm`} busy={sending}>
          <div className="space-y-3" aria-busy={sending}>
            <p className="text-sm text-gray-700">Tel que le recevra {dry.previewName}, avec un lien pour chaque personne.</p>
            <p className="text-sm"><span className="font-medium">Objet&nbsp;:</span> {dry.preview.subject}</p>
            <iframe title="Contenu de l'appel" sandbox="" srcDoc={dry.preview.html} className="w-full h-[50vh] max-h-[28rem] border border-gray-200 rounded-lg bg-white" />
            <p id={`${id}-confirm`} className="text-sm text-gray-800">
              L&apos;appel part à <strong>{people(dry.recipients)}</strong>{dry.recipients !== count && " (la liste a changé depuis l'ouverture de la page)"}. {lastCall && `${lastCall} `}{outcome} Cet envoi ne peut pas être annulé.
            </p>
            <div className="flex flex-wrap gap-3 justify-end">
              <button ref={cancelRef} type="button" aria-disabled={sending || undefined} onClick={() => { if (!sending) setDry(null) }} className={`min-h-11 text-sm text-gray-700 px-3 py-2 rounded hover:text-gray-900 ${FOCUS}`}>Revenir au choix du créneau</button>
              <button type="button" aria-disabled={sending || undefined} onClick={send} className={`min-h-11 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 aria-disabled:opacity-50 ${FOCUS}`}>{sending ? "Envoi…" : `Envoyer l'appel à ${people(dry.recipients)}`}</button>
            </div>
          </div>
        </ModalShell>
      )}
    </section>
  )
}

"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useRef, useState } from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import ModalShell from "./ModalShell"
import { announce } from "@/lib/announce"
import { appliedSentence, type ProposalReview } from "@/lib/mcp-change-review"

/**
 * The review of event changes an MCP assistant proposed (#1742, lot 5a): before → after computed by
 * the server, then « Appliquer les changements » (all or nothing, with the revision and digest the
 * organiser read) or « Rejeter ». Labels and instructions come from the assistant: plain text.
 * `blocked` is set when the event changed since the proposal: it can no longer be applied.
 * With `eventId` null (lot 5b) the proposal creates a new event: its fields come first, and applying
 * creates it as a draft, then links to it.
 */

type Props = {
  /** null: a new event the proposal creates (lot 5b). */
  eventId: string | null
  /** The event's name, or the proposed one for a new event: in the heading, so no one confuses events. */
  eventTitle: string
  proposalId: string
  revision: number
  digest: string
  clientName: string
  moment: string
  review: ProposalReview
  blocked: string[] | null
}

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const NONE = <><span aria-hidden="true">—</span><span className="sr-only">aucun</span></>

type Failure = { message: string; details: string[]; final: boolean }

export default function AssistantProposalReview({ eventId, eventTitle, proposalId, revision, digest, clientName, moment, review, blocked }: Props) {
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [failure, setFailure] = useState<Failure | null>(null)
  const [applied, setApplied] = useState<string | null>(null)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [rejectError, setRejectError] = useState<string | null>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const failureRef = useRef<HTMLDivElement>(null)
  const appliedRef = useRef<HTMLDivElement>(null)
  const isNew = eventId === null
  const base = isNew ? "/admin/events" : `/admin/events/${eventId}`
  const api = isNew ? `/api/admin/assistant-proposals/${proposalId}` : `/api/admin/events/${eventId}/assistant-proposals/${proposalId}`
  const backLabel = isNew ? "Retour aux événements" : "Retour à l'événement"

  async function apply() {
    if (busy) return
    setBusy(true)
    setFailure(null)
    announce(setStatus, isNew ? "Création en cours…" : "Application en cours…")
    const res = await fetch(`${api}/apply`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ revision, digest, notify }) }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    announce(setStatus, "")
    if (res?.ok) {
      flushSync(() => {
        setApplied(appliedSentence(data))
        if (typeof data?.eventId === "string") setCreatedId(data.eventId)
      })
      appliedRef.current?.focus()
      return
    }
    const list = Array.isArray(data?.details) ? data.details : Array.isArray(data?.workload) ? data.workload : []
    const details: string[] = list.filter((d: unknown): d is string => typeof d === "string")
    // A refused workload can be fixed elsewhere and tried again; a gone or outdated proposal cannot.
    const final = res?.status === 409 && data?.code !== "workload"
    flushSync(() => setFailure({
      message: typeof data?.error === "string" ? data.error : isNew ? "L'événement n'a pas pu être créé. Réessayez." : "Les changements n'ont pas pu être appliqués. Réessayez.",
      details,
      final: Boolean(res) && final,
    }))
    failureRef.current?.focus()
  }

  async function reject() {
    if (busy) return
    setBusy(true)
    setRejectError(null)
    const res = await fetch(api, { method: "DELETE" }).catch(() => null)
    if (!res || (!res.ok && res.status !== 409 && res.status !== 404)) {
      setBusy(false)
      setRejectError("La proposition n'a pas pu être rejetée. Réessayez.")
      return
    }
    // A full load: the overview says it was rejected and takes the focus there.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`${base}?proposition=rejetee`)
  }

  const disabled = busy || undefined
  const h2 = isNew
    ? (applied ? `Événement créé, proposé par ${clientName}` : `Événement proposé par ${clientName}`)
    : (applied ? `Changements appliqués, proposés par ${clientName}` : `Changements proposés par ${clientName}`)
  const eventHref = isNew ? (createdId ? `/admin/events/${createdId}` : null) : base

  return (
    <div className="space-y-6">
      <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none break-words">{isNew ? `Nouvel événement proposé : « ${eventTitle} »` : `Changements proposés pour « ${eventTitle} »`}</h1>
      <p className="text-sm"><Link href={base} className={linkClass}>{backLabel}</Link></p>
      <section aria-labelledby="proposal-heading" className="space-y-2">
        <h2 id="proposal-heading" className="text-base font-semibold text-gray-900">{h2}</h2>
        {applied ? (
          <p className="text-sm text-gray-800">{isNew ? "L'événement est créé en brouillon. Le détail ci-dessous garde la proposition en mémoire jusqu'à ce que vous quittiez la page." : "Ces changements sont appliqués. La liste ci-dessous les garde en mémoire jusqu'à ce que vous quittiez la page."}</p>
        ) : isNew ? (
          <p className="text-sm text-gray-800">Proposé le {moment}. Aucun événement n&apos;est encore créé. Un assistant a écrit le titre, les textes, les libellés, les consignes et les questions : relisez-les.</p>
        ) : (
          <p className="text-sm text-gray-800">Proposé le {moment}. Rien n&apos;a encore changé. Un assistant a écrit les libellés, les consignes et les questions : relisez-les.</p>
        )}
      </section>

      {review.event && (
        <section aria-labelledby="proposal-event" className="space-y-2">
          <h3 id="proposal-event" className="text-sm font-semibold text-gray-900">Nouvel événement</h3>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="font-medium text-gray-900 break-words">{review.event.title}</p>
            <p className="text-sm text-gray-800">{review.event.days}</p>
            {review.event.fields.length > 0 && (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                {review.event.fields.map((f) => (
                  <div key={f.field} className="contents">
                    <dt className="text-gray-700">{f.field}</dt>
                    <dd className="text-gray-900 break-words whitespace-pre-wrap">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-2 text-sm text-gray-700">Créé en brouillon : il n&apos;est pas publié tant que vous ne le publiez pas.</p>
          </div>
        </section>
      )}

      {review.sectors.length > 0 && (
        <section aria-labelledby="proposal-sectors" className="space-y-2">
          <h3 id="proposal-sectors" className="text-sm font-semibold text-gray-900">Secteurs</h3>
          <ul role="list" className="space-y-1 text-sm text-gray-900">
            {review.sectors.map((s, i) => (
              <li key={i} className="break-words">
                {s.kind === "created" ? <>Nouveau secteur : {s.name}</> : <>Secteur renommé : {s.from} devient {s.to}</>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {review.created.length > 0 && (
        <section className="space-y-2">
          <h3 id="proposal-created" className="text-sm font-semibold text-gray-900">Créneaux ajoutés ({review.created.length})</h3>
          <div role="region" aria-labelledby="proposal-created" tabIndex={0} className={`overflow-x-auto rounded-xl border border-gray-200 bg-white ${focusRing}`}>
            <table className="min-w-full text-sm">
              <caption className="sr-only">{review.created.length} créneaux ajoutés par la proposition</caption>
              <thead className="bg-gray-50 text-left text-gray-700">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Poste</th>
                  <th scope="col" className="px-3 py-2 font-medium">Jour</th>
                  <th scope="col" className="px-3 py-2 font-medium">Horaire</th>
                  <th scope="col" className="px-3 py-2 font-medium">Libellé</th>
                  <th scope="col" className="px-3 py-2 font-medium">Places</th>
                  <th scope="col" className="px-3 py-2 font-medium">Minimum</th>
                  <th scope="col" className="px-3 py-2 font-medium">Secteur</th>
                  <th scope="col" className="px-3 py-2 font-medium">Options</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-900">
                {review.created.map((c, i) => (
                  <tr key={i}>
                    <th scope="row" className="px-3 py-2 text-left font-medium break-words">{c.roleName}</th>
                    <td className="px-3 py-2 whitespace-nowrap">{c.day}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{c.hours}</td>
                    <td className="px-3 py-2 break-words">{c.label || NONE}</td>
                    <td className="px-3 py-2">{c.capacity}</td>
                    <td className="px-3 py-2">{c.minimum}</td>
                    <td className="px-3 py-2 break-words">{c.sector}</td>
                    <td className="px-3 py-2 break-words whitespace-pre-wrap">{c.options.length ? c.options.join(" ; ") : NONE}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {review.edited.length > 0 && (
        <section aria-labelledby="proposal-edited" className="space-y-2">
          <h3 id="proposal-edited" className="text-sm font-semibold text-gray-900">Créneaux modifiés ({review.edited.length})</h3>
          <ul role="list" className="space-y-3">
            {review.edited.map((e) => (
              <li key={e.shiftId} className="rounded-xl border border-gray-200 bg-white p-4">
                <h4 className="font-medium text-gray-900 break-words">{e.heading}</h4>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  {e.changes.map((c) => (
                    <div key={c.field} className="contents">
                      <dt className="text-gray-700">{c.field}</dt>
                      <dd className="text-gray-900 break-words whitespace-pre-wrap">{c.from}, devient {c.to}</dd>
                    </div>
                  ))}
                </dl>
                {e.reschedules && e.people > 0 && (
                  <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <span aria-hidden="true">⚠ </span>
                    {e.people > 1 ? `${e.people} personnes inscrites : leur horaire change.` : "1 personne inscrite : son horaire change."}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {review.questions.length > 0 && (
        <section aria-labelledby="proposal-questions" className="space-y-2">
          <h3 id="proposal-questions" className="text-sm font-semibold text-gray-900">Questions d&apos;inscription ajoutées ({review.questions.length})</h3>
          <ul role="list" className="space-y-2">
            {review.questions.map((q, i) => (
              <li key={i} className="rounded-xl border border-gray-200 bg-white p-4 text-sm">
                <h4 className="font-medium text-gray-900 break-words whitespace-pre-wrap">{q.label}</h4>
                <p className="mt-1 text-gray-800 break-words">{q.details.join(" ; ")}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="proposal-decision" className="space-y-3 border-t border-gray-200 pt-4">
        <h3 id="proposal-decision" className="sr-only">Décision</h3>
        {applied ? (
          <div ref={appliedRef} tabIndex={-1} className={`rounded-xl border border-green-300 bg-green-50 p-4 text-sm text-green-900 space-y-2 ${focusRing}`}>
            <p>{applied}</p>
            {isNew
              ? <p><Link href={eventHref ?? base} className={linkClass}>{eventHref ? "Ouvrir l'événement" : "Voir les événements"}</Link></p>
              : <p><Link href={`${base}/shifts`} className={linkClass}>Voir les créneaux</Link></p>}
          </div>
        ) : blocked ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-2">
            <p>{isNew ? "Cette proposition ne peut plus être appliquée. Demandez à l'assistant de la refaire, ou rejetez-la." : "Cette proposition ne peut plus être appliquée : l'événement a changé depuis. Demandez à l'assistant de la refaire, ou rejetez-la."}</p>
            {blocked.length > 0 && <ul role="list" className="list-disc pl-5">{blocked.map((d, i) => <li key={i}>{d}</li>)}</ul>}
          </div>
        ) : null}

        {failure && !applied && (
          <div ref={failureRef} tabIndex={-1} role="alert" className={`rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-2 ${focusRing}`}>
            <p>{failure.final ? `Cette proposition n'est plus valable. ${failure.message}` : failure.message}</p>
            {failure.details.length > 0 && <ul role="list" className="list-disc pl-5">{failure.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
            {failure.final && <p><Link href={base} className={linkClass}>{backLabel}</Link></p>}
          </div>
        )}

        {!applied && !(failure?.final) && (
          <>
            {!blocked && review.rescheduledPeople > 0 && (
              <div className="space-y-1">
                <label className="flex items-start gap-2 text-sm text-gray-900">
                  <input
                    type="checkbox"
                    checked={notify}
                    aria-describedby="proposal-notify-hint"
                    aria-disabled={disabled}
                    onChange={(e) => { if (!busy) setNotify(e.target.checked) }}
                    className={`mt-0.5 h-4 w-4 rounded border-gray-500 ${focusRing}`}
                  />
                  Prévenir par email les personnes inscrites dont l&apos;horaire change
                </label>
                <p id="proposal-notify-hint" className="pl-6 text-sm text-gray-700">
                  Elles reçoivent le message « créneau modifié » avec le nouvel horaire, comme quand vous modifiez un créneau vous-même.
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              {!blocked && (
                <button type="button" onClick={apply} aria-disabled={disabled} aria-busy={disabled} className={`bg-blue-700 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-800 ${focusRing} ${busy ? "opacity-60 cursor-not-allowed" : ""}`}>
                  {busy ? (isNew ? "Création…" : "Application…") : isNew ? "Créer l'événement en brouillon" : "Appliquer les changements"}
                </button>
              )}
              <button type="button" onClick={() => { if (!busy) { setRejectError(null); setConfirm(true) } }} aria-disabled={disabled} className={`border border-gray-300 bg-white text-gray-900 px-4 py-2 rounded-xl text-sm font-medium hover:bg-gray-50 ${focusRing}`}>
                Rejeter
              </button>
            </div>
          </>
        )}
        <p role="status" className="text-sm text-gray-700">{status}</p>
      </section>

      {confirm && (
        <ModalShell
          title={isNew ? "Rejeter cet événement ?" : "Rejeter ces changements ?"}
          role="alertdialog"
          onClose={() => { if (!busy) setConfirm(false) }}
          initialFocusRef={keepRef}
          describedBy={rejectError ? "proposal-reject-text proposal-reject-error" : "proposal-reject-text"}
          closeOnBackdrop={false}
          busy={busy}
        >
          <div className="space-y-4" aria-busy={busy}>
            <p id="proposal-reject-text" className="text-sm text-gray-800">{isNew ? "Aucun événement n'est créé." : "L'événement ne change pas."} La proposition de {clientName} est supprimée.</p>
            {rejectError && <p id="proposal-reject-error" role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{rejectError}</p>}
            <div className="flex gap-3 justify-end flex-wrap">
              <button ref={keepRef} type="button" aria-disabled={disabled} onClick={() => { if (!busy) setConfirm(false) }} className={`text-sm text-gray-700 px-3 py-2 rounded hover:text-gray-900 ${focusRing}`}>
                Garder la proposition
              </button>
              <button type="button" aria-disabled={disabled} onClick={reject} className={`bg-red-700 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-red-800 ${focusRing} ${busy ? "opacity-60 cursor-not-allowed" : ""}`}>
                {busy ? "Rejet…" : isNew ? "Rejeter l'événement" : "Rejeter les changements"}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  )
}

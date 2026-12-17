"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useRef, useState, useTransition } from "react"
import { flushSync } from "react-dom"
import { useRouter } from "next/navigation"
import ModalShell from "../ModalShell"
import { announce } from "@/lib/announce"

export type AssistantDraftItem = {
  id: string
  clientName: string
  subject: string
  message: string
  audienceLabel: string
  /** « 16 déc., 14:05 », in the organisation's zone. */
  created: string
  /** « 15 janv. », in the organisation's zone. */
  expires: string
  /** The one open in the form below. */
  open: boolean
}

/**
 * « Brouillons préparés par un assistant » (#1742, lot 4): messages an MCP assistant wrote for this
 * event, waiting for the organiser, in their own section before « Écrire aux bénévoles ». « Ouvrir »
 * fills the form below, where everything can be
 * changed before it goes; « Supprimer » discards it. Shown only when there are some. The text
 * comes from the assistant: plain text, never interpreted, and said to be checked.
 */
export default function AssistantDrafts({ eventId, items }: { eventId: string; items: AssistantDraftItem[] }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [confirm, setConfirm] = useState<AssistantDraftItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState("")
  const keepRef = useRef<HTMLButtonElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  if (items.length === 0 && !status) return null

  function closeDialog() {
    if (busy) return
    setConfirm(null)
  }

  async function discard(item: AssistantDraftItem) {
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/admin/events/${eventId}/assistant-drafts/${item.id}`, { method: "DELETE" }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (!res || (!res.ok && res.status !== 409)) {
      setError(typeof data?.error === "string" ? data.error : "Le brouillon n'a pas pu être supprimé. Réessayez.")
      return
    }
    // Gone either way (409: sent or discarded meanwhile): the list is refreshed, the heading keeps the focus.
    flushSync(() => setConfirm(null))
    // The last draft gone, the section keeps only its heading and status; the open one gone, the
    // form reloads without it and takes the focus.
    if (!item.open) headingRef.current?.focus()
    announce(setStatus, res.ok ? `Brouillon « ${item.subject} » supprimé.` : "Ce brouillon avait déjà été envoyé ou supprimé.")
    // Discarding the draft open in the form leaves the form without it.
    // The open one gone, a full load of the page without it, back on the form.
    // A full load on purpose: the form keeps its fields across a client navigation, and would keep
    // the text and id of the draft just deleted.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (item.open) window.location.assign(`/admin/events/${eventId}/message#message-write`)
    else startTransition(() => router.refresh())
  }

  return (
    <section aria-labelledby="assistant-drafts-heading" className="space-y-3">
      <h2 id="assistant-drafts-heading" ref={headingRef} tabIndex={-1} className="text-base font-semibold text-gray-900 focus:outline-none">Brouillons préparés par un assistant</h2>
      {items.length > 0 && <p className="text-sm text-gray-700">
        Rien n&apos;est parti : relisez chaque brouillon avant de l&apos;envoyer. Le texte a été écrit par un assistant IA et peut contenir des erreurs. Un brouillon non envoyé est supprimé après 30 jours.
      </p>}
      {items.length > 0 && (
        <ol role="list" className="space-y-3">
          {items.map((d) => (
            <li key={d.id} className={`rounded-xl border bg-white p-4 ${d.open ? "border-blue-600" : "border-gray-200"}`}>
              <article aria-labelledby={`assistant-draft-${d.id}`}>
                <h3 id={`assistant-draft-${d.id}`} className="font-medium text-gray-900 break-words">{d.subject}</h3>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-gray-600">Préparé par</dt>
                  <dd className="text-gray-900">{d.clientName}, le {d.created}</dd>
                  <dt className="text-gray-600">Pour</dt>
                  <dd className="text-gray-900">{d.audienceLabel}</dd>
                  <dt className="text-gray-600">Supprimé le</dt>
                  <dd className="text-gray-900">{d.expires}, s&apos;il n&apos;est pas envoyé</dd>
                </dl>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                    Voir le texte<span className="sr-only"> : « {d.subject} »</span>
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 text-sm text-gray-800">{d.message}</p>
                </details>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {d.open ? (
                    <p className="text-sm text-gray-700">Ouvert dans le formulaire ci-dessous.</p>
                  ) : (
                    // A full page load: the form starts again from the draft's text.
                    <a
                      href={`/admin/events/${eventId}/message?brouillon=${encodeURIComponent(d.id)}#message-write`}
                      className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded px-1 py-1 -mx-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      Ouvrir dans le formulaire<span className="sr-only"> : « {d.subject} »</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => { setError(null); setConfirm(d) }}
                    className="text-sm font-medium text-red-700 underline underline-offset-2 hover:text-red-900 rounded px-1 py-1 -mx-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  >
                    Supprimer<span className="sr-only"> le brouillon « {d.subject} »</span>
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ol>
      )}
      <p role="status" className="text-sm text-gray-700">{status}</p>

      {confirm && (
        <ModalShell
          title="Supprimer ce brouillon ?"
          role="alertdialog"
          onClose={closeDialog}
          initialFocusRef={keepRef}
          describedBy={error ? "assistant-draft-delete-text assistant-draft-delete-error" : "assistant-draft-delete-text"}
          closeOnBackdrop={false}
          busy={busy}
        >
          <div className="space-y-4" aria-busy={busy}>
            <p id="assistant-draft-delete-text" className="text-sm text-gray-800">
              Le brouillon « {confirm.subject} » préparé par {confirm.clientName} sera supprimé. Il n&apos;a été envoyé à personne.
            </p>
            {error && <p id="assistant-draft-delete-error" role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}
            <div className="flex gap-3 justify-end flex-wrap">
              <button ref={keepRef} type="button" aria-disabled={busy || undefined} onClick={closeDialog} className="text-sm text-gray-700 px-3 py-2 rounded hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                Garder le brouillon
              </button>
              <button type="button" aria-disabled={busy || undefined} onClick={() => discard(confirm)} className={`bg-red-700 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${busy ? "opacity-60 cursor-not-allowed" : ""}`}>
                {busy ? "Suppression…" : "Supprimer le brouillon"}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </section>
  )
}

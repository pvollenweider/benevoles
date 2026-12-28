"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { teamNameOf } from "@/lib/team-name"
import { useId, useRef, useState } from "react"
import { flushSync } from "react-dom"
import ModalShell from "@/components/admin/ModalShell"
import { OrgUnavailableText } from "@/components/public/OrgUnavailableNotice"
import { announce } from "@/lib/announce"
import { titleWithSiteName } from "@/lib/document-title"
import { isOrgUnavailable } from "@/lib/org-lifecycle"
import {
  REPLACEMENT_CONVENTION_MISSING, REPLACEMENT_HEADINGS, REPLACEMENT_REQUEST_FAILED, REPLACEMENT_TEXTS, REPLACEMENT_TITLES, REPLACEMENT_TOO_MANY,
  refusalOutcome, type ReplacementDetails, type ReplacementPageState, type ReplacementView,
} from "@/lib/replacement-call"
import { requireTokenPath } from "@/lib/token-path"

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const LINK = `text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded ${FOCUS}`
const SECONDARY = `min-h-11 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 aria-disabled:cursor-wait ${FOCUS}`

/**
 * « Une place s'est libérée » (#1927): one shift, one button to take it, and a way out of these
 * calls. Each outcome replaces the page's content and its heading takes the focus; what can be tried
 * again is said next to the button, which keeps it.
 */
export default function ReplacementCallPage({ token, state, details, contact, organizationName, siteContact }: {
  token: string
  state: ReplacementPageState
  details: ReplacementDetails | null
  /** The organisation's address, for a refusal it could solve. */
  contact: string | null
  organizationName: string | null
  /** The instance's address, when the organisation's space is closed. */
  siteContact: string | null
}) {
  const id = useId()
  const [view, setView] = useState<ReplacementView>(state)
  const [refusal, setRefusal] = useState("")
  const [busy, setBusy] = useState<null | "accept" | "stop">(null)
  const [error, setError] = useState("")
  const [stopError, setStopError] = useState("")
  const [accepted, setAccepted] = useState(false)
  const [conventionError, setConventionError] = useState("")
  const [showConvention, setShowConvention] = useState(false)
  const [stopOpen, setStopOpen] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const boxRef = useRef<HTMLInputElement>(null)
  const conventionRef = useRef<HTMLButtonElement>(null)
  const stopRef = useRef<HTMLButtonElement>(null)
  const questionRef = useRef<HTMLParagraphElement>(null)

  function show(next: ReplacementView, text = "") {
    flushSync(() => { setRefusal(text); setView(next); setStopOpen(false) })
    document.title = titleWithSiteName(REPLACEMENT_TITLES[next])
    headingRef.current?.focus()
  }

  async function post(body: object, fail: (text: string) => void): Promise<{ status?: string; reason?: Parameters<typeof refusalOutcome>[0]; stopped?: boolean } | null> {
    try {
      const res = await fetch(requireTokenPath("/api/public/remplacement", token), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => null)
      if (res.status === 429) { fail(REPLACEMENT_TOO_MANY); return null }
      if (res.status === 403 && isOrgUnavailable(data)) { show("unavailable"); return null }
      if (data && (res.ok || data.reason)) return data
    } catch { /* said below */ }
    fail(REPLACEMENT_REQUEST_FAILED)
    return null
  }

  async function accept(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setError("")
    if (details?.convention && !accepted) {
      // In place before the focus, so the box is read with its error.
      flushSync(() => setConventionError(REPLACEMENT_CONVENTION_MISSING))
      boxRef.current?.focus()
      return
    }
    setBusy("accept")
    const data = await post({ action: "accept", conventionHash: details?.convention?.hash ?? null }, (text) => announce(setError, text))
    setBusy(null)
    if (!data) return
    if (data.status) return show(data.status === "requested" ? "requestSent" : "taken")
    const outcome = refusalOutcome(data.reason!)
    if ("error" in outcome) announce(setError, outcome.error)
    else show(outcome.view, "text" in outcome ? outcome.text : "")
  }

  async function stop() {
    if (busy) return
    setStopError("")
    setBusy("stop")
    const data = await post({ action: "stop" }, (text) => announce(setStopError, text))
    setBusy(null)
    // « Stopped » only when the server did it: a dead link may leave the agreement in place.
    if (data) show(data.stopped ? "stopped" : "gone")
  }

  function tick(on: boolean) {
    setAccepted(on)
    if (on) setConventionError("")
  }

  const closeConvention = () => { setShowConvention(false); conventionRef.current?.focus() }

  const summary = details && (
    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
      {([["Événement", details.eventTitle], ["Poste", details.poste], ["Date", details.day], ["Horaires", details.time], ["Lieu", details.place]] as const)
        .filter(([, value]) => value)
        .map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-gray-700">{term}</dt>
            <dd className="min-w-0 break-words font-medium text-gray-900">{value}</dd>
          </div>
        ))}
    </dl>
  )

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 break-words outline-none">{REPLACEMENT_HEADINGS[view]}</h1>
      {view === "unavailable" && <div className="mt-2"><OrgUnavailableText audience="volunteer" contact={siteContact} /></div>}
      {(refusal || REPLACEMENT_TEXTS[view]) && <p className="mt-2 text-sm text-gray-700">{refusal || REPLACEMENT_TEXTS[view]}</p>}
      {view === "refused" && contact && (
        <p className="mt-2 text-sm text-gray-700 wrap-anywhere">Besoin d&apos;aide ? Contacte {teamNameOf(organizationName)}&nbsp;: <a href={`mailto:${contact}`} className={LINK}>{contact}</a></p>
      )}
      {view !== "gone" && view !== "stopped" && view !== "unavailable" && summary}

      {view === "open" && details && (
        <>
          <form noValidate onSubmit={accept} className="mt-4 space-y-3">
            {details.requiresApproval && <p className="text-sm text-gray-700">Ta demande doit d&apos;abord être acceptée. Tu recevras la réponse par email.</p>}
            {details.convention && (
              <div>
                <div className="flex min-h-11 items-start gap-3 py-2">
                  <input
                    ref={boxRef}
                    id={`${id}-convention`}
                    type="checkbox"
                    checked={accepted}
                    onChange={(e) => tick(e.target.checked)}
                    aria-labelledby={`${id}-convention-text`}
                    aria-required="true"
                    aria-invalid={!!conventionError || undefined}
                    aria-describedby={conventionError ? `${id}-convention-error` : undefined}
                    className={`h-6 w-6 shrink-0 cursor-pointer accent-blue-600 ${FOCUS}`}
                  />
                  <span id={`${id}-convention-text`} className="min-w-0 text-sm text-gray-700">
                    <label htmlFor={`${id}-convention`} className="cursor-pointer">J&apos;ai lu et j&apos;accepte la</label>{" "}
                    <button ref={conventionRef} type="button" onClick={() => setShowConvention(true)} className={LINK}>convention des bénévoles</button>
                    <span aria-hidden="true">.</span>
                  </span>
                </div>
                <p id={`${id}-convention-error`} role="alert" className={conventionError ? "text-sm text-red-700" : "sr-only"}>{conventionError}</p>
              </div>
            )}
            <button
              type="submit"
              aria-disabled={!!busy || undefined}
              className={`w-full min-h-11 rounded-xl bg-blue-600 px-4 py-3 text-sm font-medium text-white hover:bg-blue-700 aria-disabled:cursor-wait aria-disabled:opacity-90 ${FOCUS}`}
            >
              {busy === "accept" ? "Envoi en cours…" : details.requiresApproval ? "Demander la place" : "Prendre la place"}
            </button>
            <p role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error}</p>
          </form>
          <p className="mt-3 text-sm text-gray-700">Tu ne peux pas ? Tu n&apos;as rien à faire.</p>
        </>
      )}

      {view !== "gone" && view !== "stopped" && view !== "unavailable" && (
        <div className="mt-6 border-t border-gray-200 pt-4 text-sm text-gray-700">
          {stopOpen ? (
            <>
              <p ref={questionRef} tabIndex={-1} className="outline-none">Ne plus recevoir de propositions de remplacement pour cet événement ? Tes inscriptions ne changent pas.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => void stop()} aria-disabled={!!busy || undefined} className={SECONDARY}>{busy === "stop" ? "Envoi en cours…" : "Ne plus en recevoir"}</button>
                <button type="button" aria-disabled={busy === "stop" || undefined} onClick={() => { if (busy === "stop") return; flushSync(() => { setStopOpen(false); setStopError("") }); stopRef.current?.focus() }} className={SECONDARY}>Annuler</button>
              </div>
            </>
          ) : (
            <button ref={stopRef} type="button" onClick={() => { flushSync(() => setStopOpen(true)); questionRef.current?.focus() }} className={`min-h-11 text-left ${LINK}`}>Je ne veux plus recevoir ces propositions</button>
          )}
          <p role="alert" className={stopError ? "mt-2 text-red-700" : "sr-only"}>{stopError}</p>
        </div>
      )}

      {showConvention && details?.convention && (
        <ModalShell title="Convention des bénévoles" onClose={closeConvention} closeOnBackdrop={false} panelClassName="max-w-lg">
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{details.convention.text}</div>
          <div className="mt-4 border-t border-gray-100 pt-4">
            <button type="button" onClick={() => { tick(true); closeConvention() }} className={`w-full min-h-11 rounded-xl bg-blue-600 py-2.5 text-sm font-medium text-white hover:bg-blue-700 ${FOCUS}`}>J&apos;ai lu et j&apos;accepte</button>
          </div>
        </ModalShell>
      )}
    </>
  )
}

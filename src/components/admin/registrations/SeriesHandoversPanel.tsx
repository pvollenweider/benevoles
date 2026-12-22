"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useRouter } from "next/navigation"
import ConfirmActionModal from "../ConfirmActionModal"
import type { OrganiserHandover } from "@/lib/series-handover-admin"
import {
  decisionLead, decisionMessage, endedState, handoverButtonSuffix, handoverDatesText, handoverDeadlineText, handoverKeptText,
  handoverLead, handoverOpenText, handoverSlot,
} from "@/lib/series-handover-admin-copy"

/**
 * « Passations de séries » (#1923, lot 5d-4, beta), on the registrations page, after the swaps:
 * the handovers an organiser must decide (who, which slot, the dates that would pass as they are
 * now, those the holder keeps because the decision waited, the last day to decide), with
 * « Valider la passation » or « Refuser » behind a confirmation; then those waiting for the
 * person's answer, then the recent ended ones. Same interaction as the swaps panel: after a
 * decision, focus on the heading, the result said just after (an alert when nothing happened),
 * then the page reloads. The section is rendered by the server, so the email's #passations lands.
 */
export default function SeriesHandoversPanel({ eventId, handovers, today }: {
  eventId: string
  handovers: OrganiserHandover[]
  /** "YYYY-MM-DD" in the organisation's calendar, to write years only when needed. */
  today: string
}) {
  const router = useRouter()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [target, setTarget] = useState<{ h: OrganiserHandover; approve: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState("")
  const [conflict, setConflict] = useState("")
  const announceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (announceTimer.current) clearTimeout(announceTimer.current) }, [])
  // Followed from the email: the heading takes the focus, so a screen reader lands here for sure.
  useEffect(() => { if (window.location.hash === "#passations") headingRef.current?.focus() }, [])

  const toDecide = handovers.filter((h) => h.status === "approval")
  const waiting = handovers.filter((h) => h.status === "open")
  const ended = handovers.filter((h) => h.status !== "approval" && h.status !== "open")

  async function decide() {
    if (!target || busy) return
    setBusy(true)
    setError(null)
    // null: the request never reached the server (connection); otherwise what it answered.
    let answer: { kind: string; reason?: string } | null = null
    let httpOk = false
    try {
      const res = await fetch(`/api/admin/events/${eventId}/handovers/${target.h.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve: target.approve }),
      })
      httpOk = res.ok || res.status === 404
      answer = res.status === 404 ? { kind: "not_found" }
        : res.status === 401 || res.status === 403 ? { kind: "session" }
        : res.ok ? (await res.json().catch(() => null)) ?? { kind: "error" }
        : { kind: "error" }
    } catch {
      answer = null
    }
    setBusy(false)
    const message = decisionMessage(target.h, answer)
    // The request did not go through: the dialog stays open with its error, nothing changed.
    if (!httpOk) { setError(message.text); return }
    flushSync(() => setTarget(null))
    headingRef.current?.focus()
    if (announceTimer.current) clearTimeout(announceTimer.current)
    announceTimer.current = setTimeout(() => (message.ok ? setStatus(message.text) : setConflict(message.text)), 150)
    router.refresh()
  }

  const open = (h: OrganiserHandover, approve: boolean) => { setError(null); setStatus(""); setConflict(""); setTarget({ h, approve }) }

  return (
    <section id="passations" aria-labelledby="passations-heading" className="space-y-3 scroll-mt-4" data-handovers-panel="1">
      <h2 id="passations-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-gray-900 focus:outline-hidden">
        Passations de séries <span className="ml-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-700"><span className="sr-only">(</span>bêta<span className="sr-only">)</span></span>
      </h2>
      <p className="text-sm text-gray-700">Un bénévole qui vient à toutes les dates d&apos;un créneau peut passer sa série à quelqu&apos;un d&apos;autre. Quand l&apos;événement fait valider les échanges, ou qu&apos;une date est sur validation, la passation acceptée attend ici votre accord, deux semaines au plus&nbsp;: rien ne change avant.</p>
      <p role="status" className={status ? "text-sm font-medium text-green-800" : "sr-only"}>{status}</p>
      <p role="alert" className={conflict ? "text-sm font-medium text-red-800" : "sr-only"}>{conflict}</p>

      <h3 className="text-sm font-semibold text-gray-900">À valider</h3>
      {toDecide.length === 0 ? (
        <p className="text-sm text-gray-700">Aucune passation n&apos;attend votre validation.</p>
      ) : (
        <ul role="list" className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
          {toDecide.map((h) => {
            const kept = handoverKeptText(h, today)
            const suffix = <span className="sr-only">{handoverButtonSuffix(h)}</span>
            return (
              <li key={h.id} className="space-y-2 px-4 py-3" data-handover-id={h.id}>
                <p className="break-words text-sm font-medium text-gray-900">{handoverLead(h)}</p>
                <p className="text-sm text-gray-800">{handoverSlot(h)}</p>
                <p className="text-sm text-gray-800">{handoverDatesText(h, today)}</p>
                {kept && <p className="text-sm text-gray-900">{kept}</p>}
                <p className="text-sm text-gray-700">{handoverDeadlineText(h, today)}</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={() => open(h, true)}
                    className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                    Valider la passation{suffix}
                  </button>
                  <button type="button" onClick={() => open(h, false)}
                    className="min-h-11 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                    Refuser{suffix}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <h3 className="text-sm font-semibold text-gray-900">En attente de réponse</h3>
      {waiting.length === 0 ? (
        <p className="text-sm text-gray-700">Aucune proposition n&apos;attend la réponse d&apos;une personne.</p>
      ) : (
        <ul role="list" className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
          {waiting.map((h) => (
            <li key={h.id} className="space-y-1 px-4 py-3">
              <p className="break-words text-sm text-gray-800">{handoverOpenText(h, today)}</p>
            </li>
          ))}
        </ul>
      )}

      {ended.length > 0 && (
        <details className="rounded-2xl border border-gray-200 bg-white">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-gray-900 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            Terminées récemment ({ended.length})
          </summary>
          <ul role="list" className="divide-y divide-gray-100 border-t border-gray-100">
            {ended.map((h) => (
              <li key={h.id} className="space-y-1 px-4 py-3">
                <p className="text-xs font-medium text-gray-700">{endedState(h.status, h.endReason)}</p>
                <p className="break-words text-sm text-gray-800">{h.holderName} à {h.recipientName ?? h.recipientEmail}, {h.roleName}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      {target && (
        <ConfirmActionModal
          recap={{
            title: target.approve ? "Valider cette passation ?" : "Refuser cette passation ?",
            lead: decisionLead(target.h, target.approve),
            lines: [
              handoverSlot(target.h) + ".",
              ...(target.approve ? [handoverDatesText(target.h, today)] : []),
              "Les deux personnes sont prévenues par email.",
            ],
            // The one line that changes the outcome: a warning, read when the dialog opens.
            ...(target.approve && handoverKeptText(target.h, today) ? { warning: handoverKeptText(target.h, today)! } : {}),
            confirmLabel: target.approve ? "Valider la passation" : "Refuser la passation",
            danger: !target.approve,
          }}
          busy={busy}
          error={error}
          onConfirm={() => void decide()}
          onCancel={() => setTarget(null)}
        />
      )}
    </section>
  )
}

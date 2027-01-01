"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { colon } from "@/i18n/current"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { useRouter } from "next/navigation"
import ConfirmActionModal from "../ConfirmActionModal"
import { deadlineMoment } from "@/lib/cancel-deadline"
import { swapMission, swapWhen } from "@/lib/shift-swap-text"
import type { OrganiserSwap } from "@/lib/shift-swap-data"
import { AvailabilityAckFields, useAvailabilityAck } from "../AvailabilityAck"

/**
 * « Échanges de créneaux » (#1174, beta), on the registrations page: the swaps waiting for the
 * organisers' approval (each person's « cède … / reçoit … » on its own line, the deadline,
 * « Valider l'échange » or « Refuser » with a confirmation, as for a request), then those under way
 * (read only), then the latest ended ones in a disclosure. After a decision the dialog closes,
 * focus goes to the section's heading, the result is said just after and the page reloads.
 */

const STATES = ["open", "offered", "approval", "applied", "withdrawn", "refused", "expired", "impossible", "cancelled"] as const
const isState = (state: string): state is (typeof STATES)[number] => (STATES as readonly string[]).includes(state)

function Person({ name, gives, receives }: { name: string; gives: OrganiserSwap["requester"]["shift"]; receives?: OrganiserSwap["requester"]["shift"] }) {
  const t = useTranslations("swapApprovals")
  const tCommon = useTranslations("common")
  return (
    <p className="break-words text-sm text-gray-800">
      {t.rich("gives", { name, shift: swapMission(gives), when: swapWhen(tCommon, gives), span: (chunks) => <span className="font-medium text-gray-900">{chunks}</span> })}
      {receives && <>{t("receives", { shift: swapMission(receives), when: swapWhen(tCommon, receives) })}</>}
    </p>
  )
}

export default function ShiftSwapsPanel({ eventId, requests, timeZone, availability = false }: {
  eventId: string
  requests: OrganiserSwap[]
  timeZone: string
  /** The event uses dated availability (#1146, lot B): validating asks for the acknowledgement when a person said they are not available for the shift they receive. */
  availability?: boolean
}) {
  const t = useTranslations("swapApprovals")
  const tCommon = useTranslations("common")
  const router = useRouter()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [target, setTarget] = useState<{ swap: OrganiserSwap; approve: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState("")
  const [conflict, setConflict] = useState("")
  // The result said just after the focus move: cleared if the panel goes first (page reloaded).
  const announceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (announceTimer.current) clearTimeout(announceTimer.current) }, [])
  // Each person and the shift they would receive.
  const swapPeople = (r: OrganiserSwap) => (r.counterpart
    ? [
      { volunteerId: r.requester.volunteerId, shiftId: r.counterpart.shift.id, firstName: r.requester.name, fullName: r.requester.name },
      { volunteerId: r.counterpart.volunteerId, shiftId: r.requester.shift.id, firstName: r.counterpart.name, fullName: r.counterpart.name },
    ]
    : [])
  const people = target?.approve ? swapPeople(target.swap) : []
  const ack = useAvailabilityAck(eventId, people, !!target?.approve && people.length > 0, "approve")

  const toApprove = requests.filter((r) => r.status === "approval")
  const underway = requests.filter((r) => r.status === "open" || r.status === "offered")
  const ended = requests.filter((r) => !["open", "offered", "approval"].includes(r.status))

  async function decide() {
    if (!target || busy) return
    if (target.approve && !ack.check()) return
    const availabilityAck = target.approve ? ack.keys() : []
    setBusy(true)
    setError(null)
    let res: Response
    try {
      res = await fetch(`/api/admin/events/${eventId}/swaps/${target.swap.requestId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve: target.approve, revision: target.swap.revision, ...(availabilityAck.length > 0 ? { availabilityAck } : {}) }),
      })
    } catch {
      setBusy(false)
      setError(t("offline"))
      return
    }
    const data = await res.json().catch(() => null)
    setBusy(false)
    // A received shift outside declared availability (#1146, lot B): the request still waits, the
    // dialog stays open with the box to tick, never the dialog's error too.
    if (res.status === 409 && ack.refused(data)) { setError(null); return }
    const names = t("both", { first: target.swap.requester.name, second: target.swap.counterpart?.name ?? t("otherPerson") })
    const done = res.ok
      ? (data?.status === "applied" ? t("done", { names }) : t("refused", { names }))
      : (data?.error ?? t("failed"))
    if (!res.ok && res.status !== 409) { setError(done); return }
    // The item leaves the list (applied, refused, or settled meanwhile: a conflict): focus to the
    // heading, the message just after (an alert for a conflict, never as a success), then reload.
    flushSync(() => setTarget(null))
    headingRef.current?.focus()
    if (announceTimer.current) clearTimeout(announceTimer.current)
    announceTimer.current = setTimeout(() => (res.ok ? setStatus(done) : setConflict(done)), 150)
    router.refresh()
  }

  const forNames = (r: OrganiserSwap) => ({ first: r.requester.name, second: r.counterpart?.name ?? t("otherPerson"), span: (chunks: ReactNode) => <span className="sr-only">{chunks}</span> })

  return (
    <section id="echanges" aria-labelledby="echanges-heading" className="space-y-3 scroll-mt-4" data-swaps-panel="1">
      <h2 id="echanges-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-gray-900 focus:outline-none">
        {t.rich("title", { span: (chunks) => <span className="ml-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-700">{chunks}</span> })}
      </h2>
      <p className="text-sm text-gray-700">{t("intro")}</p>
      <p role="status" className="text-sm font-medium text-green-800">{status}</p>
      <p role="alert" className={conflict ? "text-sm text-red-800" : "sr-only"}>{conflict}</p>

      <h3 className="text-sm font-semibold text-gray-900">{t("toApprove")}</h3>
      {toApprove.length === 0 ? (
        <p className="text-sm text-gray-700">{t("noneToApprove")}</p>
      ) : (
        <ul role="list" className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
          {toApprove.map((r) => (
            <li key={r.requestId} className="space-y-2 px-4 py-3">
              <Person name={r.requester.name} gives={r.requester.shift} receives={r.counterpart?.shift} />
              {r.counterpart && <Person name={r.counterpart.name} gives={r.counterpart.shift} receives={r.requester.shift} />}
              <p className="text-sm text-gray-700">{t("deadline", { date: deadlineMoment(tCommon, new Date(r.deadline), timeZone) })}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={() => { setError(null); setStatus(""); setConflict(""); setTarget({ swap: r, approve: true }) }}
                  className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {t.rich("approveOf", forNames(r))}
                </button>
                <button type="button" onClick={() => { setError(null); setStatus(""); setConflict(""); setTarget({ swap: r, approve: false }) }}
                  className="min-h-11 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {t.rich("refuseOf", forNames(r))}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3 className="text-sm font-semibold text-gray-900">{t("pending")}</h3>
      {underway.length === 0 ? (
        <p className="text-sm text-gray-700">{t("nonePending")}</p>
      ) : (
        <ul role="list" className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
          {underway.map((r) => (
            <li key={r.requestId} className="space-y-1 px-4 py-3">
              <p className="text-xs font-medium text-gray-700">{isState(r.status) && t(`state.${r.status}`)}</p>
              <Person name={r.requester.name} gives={r.requester.shift} receives={r.counterpart?.shift} />
              {r.counterpart && <Person name={r.counterpart.name} gives={r.counterpart.shift} receives={r.requester.shift} />}
            </li>
          ))}
        </ul>
      )}

      {ended.length > 0 && (
        <details className="rounded-2xl border border-gray-200 bg-white">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-gray-900 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("ended", { count: ended.length })}
          </summary>
          <ul role="list" className="divide-y divide-gray-100 border-t border-gray-100">
            {ended.map((r) => (
              <li key={r.requestId} className="space-y-1 px-4 py-3">
                <p className="text-xs font-medium text-gray-700">{isState(r.status) && t(`state.${r.status}`)}{r.endMessage ? `${colon()}${r.endMessage}` : ""}</p>
                <Person name={r.requester.name} gives={r.requester.shift} receives={r.counterpart?.shift} />
                {r.counterpart && <Person name={r.counterpart.name} gives={r.counterpart.shift} receives={r.requester.shift} />}
              </li>
            ))}
          </ul>
        </details>
      )}

      {target && (
        <ConfirmActionModal
          recap={{
            title: target.approve ? t("confirm.approve") : t("confirm.refuse"),
            lead: target.approve
              ? t("confirm.approveHint")
              : t("confirm.refuseHint"),
            lines: [
              t("confirm.gives", { name: target.swap.requester.name, shift: swapMission(target.swap.requester.shift), when: swapWhen(tCommon, target.swap.requester.shift) }),
              ...(target.swap.counterpart ? [t("confirm.gives", { name: target.swap.counterpart.name, shift: swapMission(target.swap.counterpart.shift), when: swapWhen(tCommon, target.swap.counterpart.shift) })] : []),
              t("told"),
              t("confirm.logged"),
            ],
            confirmLabel: target.approve ? t("confirm.approveButton") : t("confirm.refuseButton"),
            danger: !target.approve,
          }}
          busy={busy}
          error={error}
          onConfirm={() => void decide()}
          onCancel={() => setTarget(null)}
        >
          {target.approve && people.length > 0 && <AvailabilityAckFields onlyNeeded={!availability} prefix={`swap-${target.swap.requestId}`} people={people} verb="approve" state={ack} />}
        </ConfirmActionModal>
      )}
    </section>
  )
}

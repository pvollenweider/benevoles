"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useId, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ARCHIVE_GROUP_MIN, type ArchivableEvent } from "@/lib/attention"
import { useAnnounceDone } from "@/components/admin/AnnounceProvider"

const daysSince = (isoDay: string, now = Date.now()) => Math.floor((now - Date.parse(`${isoDay}T00:00:00Z`)) / 86_400_000)
const longDate = (isoDay: string) => new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })

/**
 * « Les archiver… » of the grouped item (#1634): the events ended for a long time and still
 * published, archived together after a confirmation in place that lists them, all checked, each
 * one uncheckable. One PATCH per event (the same route as « L'archiver »), so the event log and
 * the per-event rules stay as they are. A failure leaves the events it concerns listed and checked.
 * The surrounding AnnounceProvider voices the outcome and the focus moves to `focusId`.
 */
export default function ArchiveManyFromList({ events, focusId }: { events: ArchivableEvent[]; focusId: string }) {
  const router = useRouter()
  const done = useAnnounceDone()
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Some events were archived: the polite announcement already says it, the text stays without role="alert".
  const [errorSpoken, setErrorSpoken] = useState(false)
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set())
  const openerRef = useRef<HTMLButtonElement>(null)
  const firstBoxRef = useRef<HTMLInputElement>(null)
  const restoreFocus = useRef(false)
  const id = useId()

  const selected = events.filter((e) => !unchecked.has(e.id))

  useEffect(() => {
    if (confirming) firstBoxRef.current?.focus()
    else if (restoreFocus.current) {
      openerRef.current?.focus()
      restoreFocus.current = false
    }
  }, [confirming])

  function cancel() {
    if (loading) return
    restoreFocus.current = true
    setError(null)
    setConfirming(false)
  }

  function toggle(eventId: string) {
    setUnchecked((prev) => {
      const next = new Set(prev)
      if (next.has(eventId)) next.delete(eventId)
      else next.add(eventId)
      return next
    })
  }

  async function archive() {
    if (selected.length === 0) return
    setLoading(true)
    setError(null)
    setErrorSpoken(false)
    const failed: ArchivableEvent[] = []
    for (const e of selected) {
      try {
        const res = await fetch(`/api/admin/events/${e.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publicStatus: "archived" }),
        })
        if (!res.ok) failed.push(e)
      } catch {
        failed.push(e)
      }
    }
    setLoading(false)
    const archived = selected.length - failed.length
    if (failed.length === 0) {
      setConfirming(false)
      done(`${archived} ${archived > 1 ? "événements archivés" : "événement archivé"}.`, focusId)
      router.refresh()
      return
    }
    // Only the failures stay checked: a second try does not repeat what worked.
    setUnchecked(new Set(events.filter((e) => !failed.some((f) => f.id === e.id)).map((e) => e.id)))
    const titles = failed.map((f) => f.title).join(", ")
    setError(`Impossible d'archiver : ${titles}. Réessayez.`)
    if (archived > 0) {
      setErrorSpoken(true)
      // Fewer than ARCHIVE_GROUP_MIN left: the group goes away on refresh, with this dialog, so the
      // focus goes to the heading and the failed titles are in the announcement.
      done(
        `${archived} ${archived > 1 ? "événements archivés" : "événement archivé"}. Échec : ${titles}.`,
        failed.length < ARCHIVE_GROUP_MIN ? focusId : undefined,
      )
      router.refresh()
    }
  }

  if (!confirming) {
    return (
      <button
        ref={openerRef}
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex min-h-6 items-center py-1 text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        Les archiver…
        <span className="sr-only"> : {events.length} événements terminés</span>
      </button>
    )
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-desc`}
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.preventDefault(); cancel() }
      }}
      className="flex flex-col gap-2 bg-yellow-50 border border-yellow-300 rounded-xl px-3 py-2"
    >
      <span id={`${id}-label`} className="text-sm text-yellow-900 font-semibold">Archiver ces événements terminés ?</span>
      <span id={`${id}-desc`} className="text-xs text-yellow-900">
        Ils ne seront plus visibles du public. Les inscriptions restent consultables, et vous pourrez les désarchiver quand vous voulez.
      </span>
      <fieldset className="min-w-0 border border-yellow-300 rounded-lg bg-white">
        <legend className="sr-only">Événements à archiver</legend>
        <ul role="list" className="divide-y divide-gray-100">
          {events.map((e, i) => {
            const boxId = `${id}-${e.id}`
            return (
              <li key={e.id} className="flex items-center gap-3 px-3 py-2">
                <input
                  ref={i === 0 ? firstBoxRef : undefined}
                  id={boxId}
                  type="checkbox"
                  checked={!unchecked.has(e.id)}
                  onChange={() => toggle(e.id)}
                  disabled={loading}
                  className="h-4 w-4 shrink-0 rounded border-gray-500 text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
                />
                <label htmlFor={boxId} className="text-sm text-gray-900 min-w-0 break-words">
                  {e.title}{" "}
                  <span className="text-gray-700">· fini le {longDate(e.endDate)} (il y a {daysSince(e.endDate)} jours)</span>
                </label>
              </li>
            )
          })}
        </ul>
      </fieldset>
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => { if (!loading) void archive() }}
          aria-disabled={loading || selected.length === 0 || undefined}
          className="text-sm min-h-9 bg-yellow-800 text-white px-3 py-1 rounded-full font-medium hover:bg-yellow-900 aria-disabled:opacity-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
        >
          {loading ? "Archivage…" : selected.length === 0 ? "Aucun événement coché" : `Archiver ${selected.length} ${selected.length > 1 ? "événements" : "événement"}`}
        </button>
        <button
          type="button"
          onClick={cancel}
          aria-disabled={loading || undefined}
          className="text-sm min-h-9 px-2 text-yellow-900 underline hover:text-yellow-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
        >
          Annuler
        </button>
      </div>
      {error && <p role={errorSpoken ? undefined : "alert"} className="text-xs text-red-700">{error}</p>}
    </div>
  )
}

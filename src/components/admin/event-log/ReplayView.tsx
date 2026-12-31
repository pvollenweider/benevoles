"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { describeChanges, describeEntry } from "@/lib/event-log-narrative"
import type { ShiftLabel } from "@/lib/event-log-read"
import { fmtDateTime, replayHeading, isBaseline, type ExplorerEntry as EventLogEntry } from "@/lib/event-log-explorer"
import { EmptyTabPrompt } from "./Pickers"

export default function ReplayView({
  eventId, scope, onClear,
}: {
  eventId: string
  scope: { entityType: string; entityId: string }
  onClear: () => void
}) {
  const t = useTranslations("eventLog")
  const tEntry = useTranslations("eventLogEntries")
  const [entries, setEntries] = useState<EventLogEntry[]>([])
  const [shiftLabels, setShiftLabels] = useState<Record<string, ShiftLabel>>({})
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [step, setStep] = useState(0)
  const [announcement, setAnnouncement] = useState("")
  const sliderRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    queueMicrotask(() => { setLoading(true); setFailed(false) })
    const params = new URLSearchParams({ entityType: scope.entityType, entityId: scope.entityId, limit: "200" })
    // A refused or failed request says so (#1272), never « Aucun historique » as if there were none.
    fetch(`/api/admin/events/${eventId}/log?${params}`)
      .then((r) => {
        if (!r.ok) throw new Error(`log ${r.status}`)
        return r.json()
      })
      .then((data) => {
        const ordered = [...data.entries].reverse() // API returns newest-first; replay goes chronologically
        setEntries(ordered)
        setShiftLabels(data.shiftLabels)
        setStep(0)
      })
      .catch(() => { setEntries([]); setFailed(true) })
      .finally(() => setLoading(false))
  }, [eventId, scope])

  const say = useEffectEvent((entry: EventLogEntry) => {
    setAnnouncement([describeEntry(tEntry, entry, shiftLabels), ...describeChanges(tEntry, entry.changes, shiftLabels, entry.entityType)].join(". ") + ".")
  })

  // Debounced: the range input's own aria-valuetext already announces "Étape X sur Y" on every
  // step, natively and instantly. This live region only adds the entry's content (what changed),
  // and only after the user pauses — during rapid arrow-key stepping it would otherwise queue
  // one full announcement per step on top of the native one.
  useEffect(() => {
    if (entries.length === 0) return
    const entry = entries[step]
    const id = setTimeout(() => say(entry), 400)
    return () => clearTimeout(id)
  }, [step, entries, shiftLabels])

  // Loading and failure share one persistent status element, so the change of text is announced;
  // after a failure the way to another element stays at hand.
  if (loading || failed) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p role="status" className={`text-sm ${failed && !loading ? "text-red-700" : "text-gray-500"}`}>{loading ? t("loading") : t("replays.failed")}</p>
        {failed && !loading && <button onClick={onClear} className="text-xs text-gray-500 hover:text-gray-800">{t("replays.change")}</button>}
      </div>
    )
  }
  if (entries.length === 0) return <EmptyTabPrompt text={t("replays.noHistory")} />

  const entry = entries[step]

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-500">
          {t("replays.steps", { element: replayHeading(t, scope.entityType), count: entries.length })}
        </p>
        <button onClick={onClear} className="text-xs text-gray-500 hover:text-gray-800">{t("replays.change")}</button>
      </div>

      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>

      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 min-h-[88px]">
        <div className="flex items-center gap-2 mb-1">
          <p className="text-xs text-gray-600">{fmtDateTime(entry.createdAt)}</p>
          {isBaseline(entry.action) && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
              {t("generated")}
            </span>
          )}
        </div>
        <p className={`text-sm font-medium ${isBaseline(entry.action) ? "text-gray-500 italic" : "text-gray-900"}`}>{describeEntry(tEntry, entry, shiftLabels)}</p>
        {entry.changes && (
          <ul className="mt-2 space-y-0.5">
            {describeChanges(tEntry, entry.changes, shiftLabels, entry.entityType).map((line) => (
              <li key={line} className="text-xs text-gray-600 tabular-nums">{line}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          aria-label={t("replays.previous")}
          className="border border-gray-200 rounded-full w-8 h-8 flex items-center justify-center hover:bg-gray-50 disabled:opacity-30 transition-colors"
        >
          ‹
        </button>
        <input
          ref={sliderRef}
          type="range"
          min={0}
          max={Math.max(entries.length - 1, 0)}
          value={step}
          onChange={(e) => setStep(Number(e.target.value))}
          aria-label={t("replays.position")}
          aria-valuetext={t("replays.step", { number: String(step + 1), count: entries.length, date: fmtDateTime(entry.createdAt) })}
          className="flex-1 accent-blue-600"
        />
        <button
          onClick={() => setStep((s) => Math.min(entries.length - 1, s + 1))}
          disabled={step === entries.length - 1}
          aria-label={t("replays.next")}
          className="border border-gray-200 rounded-full w-8 h-8 flex items-center justify-center hover:bg-gray-50 disabled:opacity-30 transition-colors"
        >
          ›
        </button>
      </div>
    </div>
  )
}

"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale, isFrench } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { useState, useEffect, useEffectEvent, useCallback, useId, useRef } from "react"
import { batchSummary, heldSentence, sendBatchKindLabel, SEND_BATCHES_ANCHOR, type ActivityBatch } from "@/lib/send-batches"

const LINK = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

export type OrgLogEntry = {
  id: string
  actorType: string
  actorId: string | null
  actorLabel: string
  action: string
  entityType: string
  entityId: string
  changes: Record<string, { from: unknown; to: unknown }> | null
  createdAt: string
  /** A batch of emails (#1101), with its delivery as it is now; null when deleted since. */
  batch?: ActivityBatch | null
}

const ENTITY_TYPES = ["Member", "AdminUser", "NotificationOutbox", "SendBatch", "Organization"] as const

function fmtDateTime(iso: string) {
  return dateText(new Date(iso), currentLocale(), {
    timeZone: undefined, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  })
}

type LabelKey = "actions.member.created"

export default function ActivityLog() {
  const t = useTranslations("activityLog")
  const tBatch = useTranslations("sendBatches")
  const [entries, setEntries] = useState<OrgLogEntry[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [failed, setFailed] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null)
  const [entityType, setEntityType] = useState("")
  const [announcement, setAnnouncement] = useState("")

  const filterId = useId()
  // Order guard (#1798): a filter change starts a new list; an answer for an older filter, or a
  // « Charger plus » sent before the change, arriving late, is dropped.
  const listSeq = useRef(0)

  // One label per action written to OrgLog, read as « <actor> <label> ». Every code logged anywhere
  // has one (src/lib/__tests__/log-action-labels.test.ts), so none shows up raw (#704).
  const actionLabel = (action: string) => (t.has(`actions.${action}` as LabelKey) ? t(`actions.${action}` as LabelKey) : action)
  // Read by the loading effect, which the texts must not start again.
  const foundText = useEffectEvent((count: number) => t("found", { count }))

  const fetchPage = useCallback(async (cursor?: string) => {
    const params = new URLSearchParams()
    if (entityType) params.set("entityType", entityType)
    if (cursor) params.set("cursor", cursor)
    const res = await fetch(`/api/admin/settings/activity?${params}`)
    if (!res.ok) throw new Error("fetch failed")
    return res.json() as Promise<{ entries: OrgLogEntry[]; nextCursor: string | null }>
  }, [entityType])

  useEffect(() => {
    // Deferred a tick: calling setState synchronously as the very first thing an effect does
    // forces a same-commit re-render — see the identical pattern in EventLogExplorer.tsx.
    const seq = ++listSeq.current
    queueMicrotask(() => {
      // The previous filter's list and cursor go: « Charger plus » never sends the new filter
      // with the old cursor, and a failed load never leaves the old list under the new filter.
      setEntries([])
      setNextCursor(null)
      setLoadingMore(false)
      setLoading(true)
      setFailed(false)
      setLoadMoreError(null)
      fetchPage()
        .then((d) => {
          if (seq !== listSeq.current) return
          setEntries(d.entries)
          setNextCursor(d.nextCursor)
          // Cleared first: two consecutive identical announcements otherwise leave the live
          // region's text node untouched and most screen readers stay silent — see the same
          // technique in EventLogExplorer.tsx.
          setAnnouncement("")
          requestAnimationFrame(() => {
            setAnnouncement(foundText(d.entries.length))
          })
        })
        .catch(() => {
          if (seq !== listSeq.current) return
          // The list is empty now, so the alert below renders and speaks: no second announcement.
          setFailed(true)
        })
        .finally(() => { if (seq === listSeq.current) setLoading(false) })
    })
  }, [fetchPage])

  async function loadMore() {
    if (!nextCursor) return
    const seq = listSeq.current
    setLoadingMore(true)
    setLoadMoreError(null)
    try {
      const d = await fetchPage(nextCursor)
      if (seq !== listSeq.current) return
      setEntries((prev) => [...prev, ...d.entries])
      setNextCursor(d.nextCursor)
      setAnnouncement("")
      requestAnimationFrame(() => {
        setAnnouncement(t("moreFound", { count: d.entries.length }))
      })
    } catch {
      if (seq !== listSeq.current) return
      setLoadMoreError(t("moreFailed"))
      setAnnouncement("")
      requestAnimationFrame(() => { setAnnouncement(t("moreFailed")) })
    } finally {
      if (seq === listSeq.current) setLoadingMore(false)
    }
  }

  return (
    <div className="space-y-3">
      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>

      <div>
        <label htmlFor={filterId} className="block text-xs font-medium text-gray-500 mb-1">{t("filter.label")}</label>
        <select
          id={filterId}
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="border border-gray-500 rounded-lg px-3 py-1.5 text-sm bg-white"
        >
          <option value="">{t("filter.types.all")}</option>
          {ENTITY_TYPES.map((type) => <option key={type} value={type}>{t(`filter.types.${type}`)}</option>)}
        </select>
      </div>

      {/* Initial load: loading/error/empty are mutually exclusive with the list because there's
          nothing to preserve yet. Once entries exist, they stay on screen regardless of a later
          "Charger plus" failure — see loadMoreError below, rendered alongside the list, not
          instead of it. */}
      {loading && entries.length === 0 ? (
        <p role="status" className="text-sm text-gray-500">{t("loading")}</p>
      ) : failed && entries.length === 0 ? (
        <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{t("loadFailed")}</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-gray-500">{t("empty")}</p>
      ) : (
        <ul className="space-y-1.5" role="list">
          {entries.map((entry) => (
            <li key={entry.id} className="bg-white border border-gray-200 rounded-lg px-3 py-2 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-gray-800">
                  <span className="font-medium">{entry.actorLabel}</span> {actionLabel(entry.action)}
                </p>
                {entry.batch && (
                  <p className="text-sm text-gray-700 mt-0.5">
                    {sendBatchKindLabel(tBatch, entry.batch.kind)}, {entry.batch.eventTitle}{isFrench() ? "\u00a0" : ""}: {batchSummary(tBatch, entry.batch.delivery)}.
                    {heldSentence(tBatch, entry.batch.delivery) && <> {heldSentence(tBatch, entry.batch.delivery)}</>}{" "}
                    <a href={`/admin/events/${entry.batch.eventId}/message#${SEND_BATCHES_ANCHOR}`} className={LINK}>
                      {t.rich("seeMessages", { kind: sendBatchKindLabel(tBatch, entry.batch.kind), event: entry.batch.eventTitle, date: fmtDateTime(entry.createdAt), span: (chunks) => <span className="sr-only">{chunks}</span> })}
                    </a>
                  </p>
                )}
              </div>
              <time dateTime={entry.createdAt} className="text-xs text-gray-500 flex-shrink-0 whitespace-nowrap">{fmtDateTime(entry.createdAt)}</time>
            </li>
          ))}
        </ul>
      )}

      {loadMoreError && (
        <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{loadMoreError}</p>
      )}

      {nextCursor && !loading && (
        <button
          onClick={loadMore}
          disabled={loadingMore}
          className="text-sm text-blue-600 hover:text-blue-800 transition-colors disabled:opacity-50"
        >
          {loadingMore ? t("loading") : t("loadMore")}
        </button>
      )}
    </div>
  )
}

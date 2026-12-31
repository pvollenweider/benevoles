"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useState, useEffect, useCallback, useRef } from "react"
import type { ShiftLabel } from "@/lib/event-log-read"
import {
  logQueryParams,
  tabForKey,
  type ExplorerEntry as EventLogEntry,
  type Tab,
} from "@/lib/event-log-explorer"
import ExploreList from "./event-log/ExploreList"
import FilterBar from "./event-log/FilterBar"
import { ReplayPicker, StoryPicker } from "./event-log/Pickers"
import ReplayView from "./event-log/ReplayView"
import StoryView from "./event-log/StoryView"
import TabButton from "./event-log/TabButton"

export default function EventLogExplorer({ eventId, initialSince = "" }: { eventId: string; initialSince?: string }) {
  const t = useTranslations("eventLog")
  const [tab, setTab] = useState<Tab>("explore")
  const [entries, setEntries] = useState<EventLogEntry[]>([])
  const [shiftLabels, setShiftLabels] = useState<Record<string, ShiftLabel>>({})
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  // A sentence, or the key of a failure: the read does not depend on the texts, and is not done again with them.
  const [announcement, setAnnouncement] = useState<{ key: "failed" | "baselineFailed" | "found" | "loadedMore" | "generatedCount"; count?: number } | null>(null)

  const [entityType, setEntityType] = useState("")
  const [actorType, setActorType] = useState("")
  const [action, setAction] = useState("")
  const [since, setSince] = useState(initialSince)
  const [until, setUntil] = useState("")

  // The entity scoped into "Rejouer" / "Récit" from a list row — Replay/Story stay reachable
  // tabs at all times (never disabled), each showing a prompt when nothing is scoped yet.
  const [replayEntity, setReplayEntity] = useState<{ entityType: string; entityId: string } | null>(null)
  const [storyRootId, setStoryRootId] = useState<string | null>(null)

  const [generatingBaseline, setGeneratingBaseline] = useState(false)
  // Once generated (this session or a previous one, via localStorage), the prompt disappears —
  // re-running it is harmless (the endpoint is idempotent) but pointless to keep offering. A
  // lazy initializer, not an effect: a plain synchronous read, nothing to defer.
  const [baselineDone, setBaselineDone] = useState(() => {
    try {
      return localStorage.getItem(`eventlog-baseline-done:${eventId}`) === "1"
    } catch {
      return false // private browsing / blocked storage: the button just stays offered every visit
    }
  })

  const explorePanelRef = useRef<HTMLDivElement>(null)
  const replayPanelRef = useRef<HTMLDivElement>(null)
  const storyPanelRef = useRef<HTMLDivElement>(null)

  // Order guard (#1798): each list asked for (a filter change, or « Charger plus ») gets a number;
  // a filter change makes the pages of the previous filter stale, and their late answers are dropped.
  const listSeq = useRef(0)

  const fetchEntries = useCallback(async (cursor?: string) => {
    const seq = cursor ? listSeq.current : ++listSeq.current
    const stale = () => seq !== listSeq.current
    // A new filter's list drops the previous list and cursor: « Chargement… » shows, and
    // « Charger plus » never sends the new filter with the old cursor.
    if (!cursor) {
      setNextCursor(null)
      setEntries([])
    }
    setLoading(true)
    setFailed(false)
    const params = logQueryParams({ entityType, actorType, action, since, until }, cursor)

    try {
      const res = await fetch(`/api/admin/events/${eventId}/log?${params}`)
      if (!res.ok) throw new Error("log")
      const data = await res.json()
      if (stale()) return
      setEntries((prev) => (cursor ? [...prev, ...data.entries] : data.entries))
      setShiftLabels((prev) => (cursor ? { ...prev, ...data.shiftLabels } : data.shiftLabels))
      setNextCursor(data.nextCursor)
      // Cleared first: if two consecutive fetches announce identical text (same count, twice
      // in a row), React won't touch the live region's text node and most screen readers stay
      // silent even though the visible list changed underneath. Clearing forces a real mutation.
      setAnnouncement(null)
      requestAnimationFrame(() => {
        setAnnouncement({ key: cursor ? "loadedMore" : "found", count: data.entries.length })
      })
    } catch {
      if (stale()) return
      setFailed(true)
      setAnnouncement(null)
      requestAnimationFrame(() => { setAnnouncement({ key: "failed" }) })
    } finally {
      if (!stale()) setLoading(false)
    }
  }, [eventId, entityType, actorType, action, since, until])

  useEffect(() => {
    // Deferred a tick: fetchEntries's first act is setLoading(true), and calling that
    // synchronously as the very first thing an effect does forces a same-commit re-render.
    queueMicrotask(() => { void fetchEntries() })
  }, [fetchEntries])

  // Without this, switching tabs from a button inside the panel that just got `hidden` sends
  // focus to <body> (HTML's focus-fixup algorithm) — the keyboard/screen-reader user loses
  // their place every time they use "Rejouer"/"Voir le récit", the most common path here.
  useEffect(() => {
    const panel = tab === "explore" ? explorePanelRef.current : tab === "replay" ? replayPanelRef.current : storyPanelRef.current
    panel?.focus()
  }, [tab])

  function openReplay(entry: EventLogEntry) {
    setReplayEntity({ entityType: entry.entityType, entityId: entry.entityId })
    setTab("replay")
  }

  function openStory(entry: EventLogEntry) {
    setStoryRootId(entry.id)
    setTab("story")
  }

  async function generateBaseline() {
    setGeneratingBaseline(true)
    try {
      const res = await fetch(`/api/admin/events/${eventId}/log/baseline`, { method: "POST" })
      if (!res.ok) throw new Error("baseline")
      const data = await res.json()
      setAnnouncement({ key: "generatedCount", count: data.created })
      if (data.created > 0) void fetchEntries()
      setBaselineDone(true)
      try {
        localStorage.setItem(`eventlog-baseline-done:${eventId}`, "1")
      } catch {
        // Same as the read above: no persistence, no harm — worst case the button reappears next visit.
      }
    } catch {
      setAnnouncement({ key: "baselineFailed" })
    } finally {
      setGeneratingBaseline(false)
    }
  }

  return (
    <div className="space-y-4">
      <FilterBar
        entityType={entityType} onEntityType={setEntityType}
        actorType={actorType} onActorType={setActorType}
        action={action} onAction={setAction}
        since={since} onSince={setSince}
        until={until} onUntil={setUntil}
      />

      {!baselineDone && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-gray-500 max-w-[60ch]">
            {t("baselineHint")}
          </p>
          <button
            onClick={generateBaseline}
            disabled={generatingBaseline}
            className="text-xs border border-gray-200 px-3 py-1.5 rounded-full hover:bg-gray-50 disabled:opacity-50 transition-colors flex-shrink-0"
          >
            {generatingBaseline ? t("baselineBusy") : t("baseline")}
          </button>
        </div>
      )}

      <div role="status" aria-live="polite" className="sr-only">{announcement && t(announcement.key, { count: announcement.count ?? 0 })}</div>

      <div
        role="tablist"
        aria-label={t("modes.label")}
        className="flex gap-1 border-b border-gray-200"
        onKeyDown={(e) => {
          const next = tabForKey(tab, e.key)
          if (!next) return
          e.preventDefault()
          setTab(next)
          document.getElementById(`tab-${next}`)?.focus()
        }}
      >
        <TabButton id="explore" active={tab === "explore"} onClick={() => setTab("explore")}>{t("modes.explore")}</TabButton>
        <TabButton id="replay" active={tab === "replay"} onClick={() => setTab("replay")}>{t("modes.replay")}</TabButton>
        <TabButton id="story" active={tab === "story"} onClick={() => setTab("story")}>{t("modes.story")}</TabButton>
      </div>

      <div ref={explorePanelRef} role="tabpanel" id="panel-explore" aria-labelledby="tab-explore" tabIndex={0} hidden={tab !== "explore"}>
        {tab === "explore" && (
          <ExploreList
            entries={entries}
            shiftLabels={shiftLabels}
            loading={loading}
            error={failed ? t("failed") : null}
            nextCursor={nextCursor}
            onLoadMore={() => nextCursor && fetchEntries(nextCursor)}
            onReplay={openReplay}
            onStory={openStory}
          />
        )}
      </div>

      <div ref={replayPanelRef} role="tabpanel" id="panel-replay" aria-labelledby="tab-replay" tabIndex={0} hidden={tab !== "replay"}>
        {tab === "replay" && (
          replayEntity
            ? <ReplayView eventId={eventId} scope={replayEntity} onClear={() => setReplayEntity(null)} />
            : <ReplayPicker eventId={eventId} onPick={(c) => setReplayEntity({ entityType: c.entityType, entityId: c.entityId })} />
        )}
      </div>

      <div ref={storyPanelRef} role="tabpanel" id="panel-story" aria-labelledby="tab-story" tabIndex={0} hidden={tab !== "story"}>
        {tab === "story" && (
          storyRootId
            ? <StoryView eventId={eventId} rootId={storyRootId} onClear={() => setStoryRootId(null)} />
            : <StoryPicker eventId={eventId} onPick={setStoryRootId} />
        )}
      </div>
    </div>
  )
}

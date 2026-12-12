"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useRef, useState, type Ref } from "react"
import { REPLAY_CANDIDATES_LOAD_ERROR, STORY_CANDIDATES_LOAD_ERROR } from "@/lib/event-log-explorer"

/** Shown on programmatic focus after a keyboard action only; a mouse user sees no ring. */
const FOCUS_TARGET = "focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/** `focusRef` makes the text a focus target (never a tab stop): a picker moves the focus to it after « Réessayer ». */
export function EmptyTabPrompt({ text, focusRef }: { text: string; focusRef?: Ref<HTMLDivElement> }) {
  return (
    <div ref={focusRef} tabIndex={focusRef ? -1 : undefined} className={`bg-gray-50 border border-gray-200 rounded-xl p-6 text-sm text-gray-600 text-center ${focusRef ? FOCUS_TARGET : ""}`}>
      {text}
    </div>
  )
}

type Loaded<T> = { candidates: T[] | null; failed: boolean; loading: boolean }

/**
 * The list of a picker (#1557). A refused answer (expired session, event not found), an answer
 * without a list and a network error are a failed load, said as such: never the empty state, as
 * if the log held nothing, and never an undefined list that throws while rendering.
 */
function useCandidates<T>(url: string) {
  const [state, setState] = useState<Loaded<T>>({ candidates: null, failed: false, loading: true })
  const [attempt, setAttempt] = useState(0)
  // After « Réessayer » the button leaves the page: the focus goes to the text that replaced it
  // (the list's first line or the empty state), which a screen reader reads as it lands.
  const region = useRef<HTMLParagraphElement & HTMLDivElement>(null)
  const retried = useRef(false)

  useEffect(() => {
    let cancelled = false
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`log ${r.status}`)
        return r.json()
      })
      .then((data) => {
        if (!Array.isArray(data?.candidates)) throw new Error("log candidates")
        if (!cancelled) setState({ candidates: data.candidates, failed: false, loading: false })
      })
      .catch(() => {
        if (cancelled) return
        // The button is still there and keeps the focus: a later load must not move it.
        retried.current = false
        setState({ candidates: null, failed: true, loading: false })
      })
    return () => { cancelled = true }
  }, [url, attempt])

  useEffect(() => {
    if (state.loading || state.failed || !retried.current) return
    retried.current = false
    region.current?.focus()
  }, [state])

  const retry = () => {
    if (state.loading) return
    retried.current = true
    setState((s) => ({ ...s, loading: true }))
    setAttempt((n) => n + 1)
  }
  return { ...state, retry, region }
}

/**
 * A list being loaded, or one that could not be: one status element for both, mounted from the
 * first render, so the failure is a change of its text and a screen reader announces it. The
 * way to try again comes with the failure and stays during the new load.
 */
function ListStatus({ failed, loading, text, onRetry }: { failed: boolean; loading: boolean; text: string; onRetry: () => void }) {
  return (
    <div className="space-y-2">
      <p role="status" className={`text-sm ${failed && !loading ? "text-red-700" : "text-gray-500"}`}>{loading ? "Chargement…" : text}</p>
      {failed && (
        <button
          type="button"
          onClick={onRetry}
          aria-disabled={loading || undefined}
          className="py-1 text-sm font-medium text-blue-700 underline underline-offset-2 rounded hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 aria-disabled:opacity-60 aria-disabled:cursor-default aria-disabled:no-underline"
        >
          Réessayer
        </button>
      )}
    </div>
  )
}

export interface ReplayCandidate { entityType: string; entityId: string; label: string; count: number }

/**
 * Lets "Rejouer" be used directly from its own tab: lists every entity with more than one log
 * entry (the only ones worth stepping through) instead of only being reachable via a row's
 * "Rejouer" button in Explorer.
 */
export function ReplayPicker({ eventId, onPick }: { eventId: string; onPick: (c: ReplayCandidate) => void }) {
  const { candidates, failed, loading, retry, region } = useCandidates<ReplayCandidate>(`/api/admin/events/${eventId}/log/candidates?kind=replay`)

  if (failed || candidates === null) return <ListStatus failed={failed} loading={loading} text={REPLAY_CANDIDATES_LOAD_ERROR} onRetry={retry} />
  if (candidates.length === 0) {
    return <EmptyTabPrompt focusRef={region} text="Rien à rejouer pour l'instant : aucun créneau ni inscription n'a plusieurs entrées dans le journal." />
  }

  return (
    <div className="space-y-2">
      <p ref={region} tabIndex={-1} className={`text-xs text-gray-500 rounded ${FOCUS_TARGET}`}>Choisissez un élément à rejouer pas à pas :</p>
      {candidates.map((c) => (
        <button
          key={`${c.entityType}-${c.entityId}`}
          onClick={() => onPick(c)}
          className="w-full text-left bg-white border border-gray-200 rounded-xl p-3 hover:border-blue-200 hover:bg-blue-50/50 transition-colors flex items-center justify-between gap-3"
        >
          <span className="text-sm text-gray-800">{c.label}</span>
          <span className="text-xs text-gray-600 flex-shrink-0">{c.count} entrées</span>
        </button>
      ))}
    </div>
  )
}

interface StoryCandidate { logId: string; label: string; entryCount: number }

/** Same idea as ReplayPicker, for "Récit": lists actual causal chains (roots that caused at
 *  least one other entry) — a single isolated entry narrates, but isn't a story worth picking. */
export function StoryPicker({ eventId, onPick }: { eventId: string; onPick: (logId: string) => void }) {
  const { candidates, failed, loading, retry, region } = useCandidates<StoryCandidate>(`/api/admin/events/${eventId}/log/candidates?kind=story`)

  if (failed || candidates === null) return <ListStatus failed={failed} loading={loading} text={STORY_CANDIDATES_LOAD_ERROR} onRetry={retry} />
  if (candidates.length === 0) {
    return <EmptyTabPrompt focusRef={region} text="Aucun enchaînement à raconter pour l'instant : le récit relie des actions qui en ont provoqué une autre (ex : une annulation qui libère une place)." />
  }

  return (
    <div className="space-y-2">
      <p ref={region} tabIndex={-1} className={`text-xs text-gray-500 rounded ${FOCUS_TARGET}`}>Choisissez un enchaînement à lire :</p>
      {candidates.map((c) => (
        <button
          key={c.logId}
          onClick={() => onPick(c.logId)}
          className="w-full text-left bg-white border border-gray-200 rounded-xl p-3 hover:border-blue-200 hover:bg-blue-50/50 transition-colors"
        >
          <span className="text-sm text-gray-800">{c.label}</span>
        </button>
      ))}
    </div>
  )
}

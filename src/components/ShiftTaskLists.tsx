"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { repeatedTaskLabels, shiftTaskHeadings, type ShiftTasksView, type ShiftTaskView } from "@/lib/poste-tasks"
import { teamNoteWhen } from "@/lib/team-notes"

/**
 * The tasks of the postes to tick, one list per shift (#1928): on the personal page (`mine`) and on
 * « Jour J » for the organisers and the front desk. Each box is saved at once: shown ticked
 * straight away, put back with the reason next to it when the save fails. Loads its own data, and
 * renders nothing while there is no list. The two live regions stay mounted.
 */

export type TaskTexts = {
  title: string
  intro: string
  /** « Tu pourras cocher à partir du … », around the date. */
  opens: (time: ReactNode) => ReactNode
  saved: string
  /** A box not saved, back to what it was; `reason` is the server's sentence, when it gave one. */
  failed: (task: string, wanted: boolean, reason: string | null) => string
  /** The page's own sentence for a refusal of the server (src/i18n/reply.ts); « Jour J » shows the server's. */
  refused?: (answer: { reply?: unknown; error?: unknown }) => { text: string; french: boolean } | null
}

/** The organisers' words; the volunteer's come from the catalogue (MyShiftTaskLists). */
const TEAM: TaskTexts = {
  title: "Tâches des équipes",
  intro: "Une liste par créneau, commune à toute l'équipe et sans nom. Une case vide ne veut pas dire que la tâche n'a pas été faite : elle n'a peut-être pas été cochée.",
  opens: (time) => <>Tu pourras cocher à partir du {time}.</>,
  saved: "Enregistré.",
  failed: (task, wanted, reason) => `Impossible d'enregistrer « ${task} ». La case reste ${wanted ? "décochée" : "cochée"}. ${reason ?? "Réessayez."}`,
}

const LINK = "min-h-11 rounded text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

const boxId = (shiftId: string, taskId: string) => `task-${shiftId}-${taskId}`
const headingId = (shiftId: string) => `tasks-${shiftId}`
const byId = (id: string) => () => document.getElementById(id)

const isLists = (v: unknown): v is { shifts: ShiftTasksView[] } => Array.isArray((v as { shifts?: unknown } | null)?.shifts)

export default function ShiftTaskLists({ url, voice, texts = TEAM, ownLang, timeZone, refreshKey = 0, onForbidden }: {
  /** The API of the lists: GET reads them, POST saves one box. */
  url: string
  voice: "mine" | "team"
  texts?: TaskTexts
  /** The language of what the association wrote and of the server's sentences, when the page has another one. */
  ownLang?: string
  timeZone: string
  /** Bumped by the page after a change of its registrations: the lists are read again. */
  refreshKey?: number
  /** The front desk's access ended (403). */
  onForbidden?: () => void
}) {
  const regionId = `shift-tasks-${voice}`
  const titleId = `${regionId}-title`
  const [shifts, setShifts] = useState<ShiftTasksView[]>([])
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  // The state itself lags one render behind a fast second press.
  const busyRef = useRef(new Set<string>())
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  const [frenchError, setFrenchError] = useState(false)
  // Once a list has been shown, the region keeps its box: it takes the focus of a list that goes.
  const [everShown, setEverShown] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  // Only the latest read lands, and never one that crossed a save: it would undo the box. That one
  // is done again, once the last save has its answer.
  const reads = useRef(0)
  const saves = useRef(0)
  const readAgain = useRef(false)

  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; after?: () => void } | null>(null)
  useLayoutEffect(() => {
    if (!focusRequest) return
    // Only a focus the change itself dropped: a box still there keeps it.
    if (isFocusDropped(document.activeElement)) focusFirstAvailable(focusRequest.candidates)
    focusRequest.after?.()
  }, [focusRequest])

  const forbidden = useRef(onForbidden)
  useEffect(() => { forbidden.current = onForbidden })

  /** Reads the lists; false when they could not be read. */
  const load = useCallback(function read(): Promise<boolean> {
    const n = ++reads.current
    const before = saves.current
    return fetch(url, { cache: "no-store" })
      .then((res) => {
        if (res.status === 403) forbidden.current?.()
        return res.ok ? res.json() : null
      })
      .then((next: unknown) => {
        if (!isLists(next)) return false
        if (n !== reads.current) return true
        if (busyRef.current.size > 0) { readAgain.current = true; return true }
        if (before !== saves.current) return read()
        setShifts(next.shifts)
        if (next.shifts.length > 0) setEverShown(true)
        return true
      })
      .catch(() => false)
  }, [url])

  // At the start, after a change of the registrations, and on coming back to the page: the rest of
  // the team ticks too. A failure leaves what is shown.
  useEffect(() => {
    void load()
    const onVisible = () => { if (document.visibilityState === "visible") void load() }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [load, refreshKey])

  function mark(shiftId: string, taskId: string, done: boolean) {
    setShifts((list) => list.map((s) => (s.shiftId !== shiftId ? s : { ...s, tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, done } : t)) })))
  }

  async function toggle(shift: ShiftTasksView, task: ShiftTaskView) {
    const key = boxId(shift.shiftId, task.id)
    if (busyRef.current.has(key)) return
    const done = !task.done
    saves.current++
    busyRef.current.add(key)
    setBusy(new Set(busyRef.current))
    setError("")
    setRowErrors(({ [key]: _gone, ...rest }) => rest)
    mark(shift.shiftId, task.id, done)
    let res: Response | null = null
    let answer: { error?: unknown; reply?: unknown } | null = null
    try {
      res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shiftId: shift.shiftId, taskId: task.id, done }) })
      answer = await res.json().catch(() => null)
    } catch { /* no answer: the same as a refusal */ }
    saves.current++
    busyRef.current.delete(key)
    setBusy(new Set(busyRef.current))
    if (readAgain.current && busyRef.current.size === 0) { readAgain.current = false; void load() }
    if (res?.ok) { announce(setStatus, texts.saved); return }
    mark(shift.shiftId, task.id, !done)
    setStatus("")
    if (res?.status === 403 && forbidden.current) { forbidden.current(); return }
    const said = answer && res && res.status < 500 ? (texts.refused ? texts.refused(answer) : typeof answer.error === "string" ? { text: answer.error, french: true } : null) : null
    const reason = said?.text || null
    if (res?.status === 409 && reason) {
      // Retired task, or window over: the list is read again and the row may go with it.
      await load()
      setFrenchError(!!said?.french)
      setFocusRequest({ candidates: [byId(headingId(shift.shiftId)), byId(titleId), byId(regionId)], after: () => announce(setError, reason) })
      return
    }
    setRowErrors((e) => ({ ...e, [key]: texts.failed(task.label, done, reason) }))
  }

  async function refresh() {
    if (refreshing || busyRef.current.size > 0) return
    setRefreshing(true)
    setError("")
    const ok = await load()
    setRefreshing(false)
    if (ok) setFocusRequest({ candidates: [byId(titleId), byId(regionId)], after: () => announce(setStatus, "Tâches actualisées.") })
    else { setStatus(""); announce(setError, "Les tâches n'ont pas pu être actualisées. Réessayez.") }
  }

  const headings = shiftTaskHeadings(shifts)
  const repeated = repeatedTaskLabels(shifts)
  const recent = shifts.filter((s) => voice === "mine" || !s.earlier)
  const earlier = shifts.filter((s) => voice === "team" && s.earlier)

  function renderShift(s: ShiftTasksView) {
    const heading = headings.get(s.shiftId)!
    const left = s.tasks.filter((t) => !t.done).length
    return (
      <div key={s.shiftId} className="space-y-1 border-t border-gray-100 pt-3">
        <h3 id={headingId(s.shiftId)} lang={ownLang} tabIndex={-1} className="break-words text-sm font-semibold text-gray-900 focus:outline-none">{heading}</h3>
        {s.state === "before" && <p className="text-sm text-gray-700">{texts.opens(<time dateTime={s.opensAt} lang={ownLang}>{teamNoteWhen(s.opensAt, timeZone)}</time>)}</p>}
        {s.state === "open" && voice === "team" && <p className="text-sm text-gray-700">{left === 0 ? "Toutes les tâches sont cochées." : `Non cochées : ${left} sur ${s.tasks.length}.`}</p>}
        <ul role="list" aria-labelledby={headingId(s.shiftId)} className={s.state === "before" ? "list-disc space-y-1 pl-5" : undefined}>
          {s.tasks.map((t) => {
            if (s.state !== "open") return <li key={t.id} lang={ownLang} className="break-words text-sm text-gray-900">{t.label}</li>
            const key = boxId(s.shiftId, t.id)
            return (
              <li key={t.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 py-2 text-sm text-gray-900 hover:bg-gray-50">
                  {/* aria-disabled, not disabled: the box just pressed keeps focus while it is saved. */}
                  <input
                    id={key}
                    type="checkbox"
                    checked={t.done}
                    onChange={() => void toggle(s, t)}
                    aria-disabled={busy.has(key) || undefined}
                    aria-describedby={rowErrors[key] ? `${key}-error` : undefined}
                    className="h-5 w-5 shrink-0 accent-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  />
                  <span lang={ownLang} className="min-w-0 break-words">{t.label}{repeated.has(t.label) && <span className="sr-only">, {heading}</span>}</span>
                </label>
                {rowErrors[key] && <p id={`${key}-error`} role="alert" className="pb-2 pl-9 text-sm text-red-800">{rowErrors[key]}</p>}
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  const shown = shifts.length > 0
  return (
    // Without a box while there is nothing to show: an empty one would widen the page's spacing.
    <div id={regionId} tabIndex={-1} className={shown || error || everShown ? "scroll-mt-4 focus:outline-none" : "contents"}>
      <p role="status" className="sr-only">{status}</p>
      <p role="alert" lang={error && frenchError ? ownLang : undefined} className={error ? "mb-2 text-sm text-red-800" : "sr-only"}>{error}</p>
      {shown && (
        <section aria-labelledby={titleId} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <div>
            <h2 id={titleId} tabIndex={-1} className={`${voice === "team" ? "text-base" : "text-sm"} font-semibold text-gray-900 focus:outline-none`}>{texts.title}</h2>
            <p className="mt-1 text-sm text-gray-700">{texts.intro}</p>
          </div>
          {voice === "team" && <button type="button" onClick={() => void refresh()} aria-disabled={refreshing || busy.size > 0 || undefined} className={LINK}>Actualiser les tâches</button>}
          {recent.map(renderShift)}
          {earlier.length > 0 && (
            <details className="border-t border-gray-100 pt-1">
              <summary className="min-h-11 cursor-pointer rounded py-3 text-sm font-medium text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Créneaux terminés des 7 derniers jours ({earlier.length})</summary>
              <div className="space-y-3">{earlier.map(renderShift)}</div>
            </details>
          )}
        </section>
      )}
    </div>
  )
}

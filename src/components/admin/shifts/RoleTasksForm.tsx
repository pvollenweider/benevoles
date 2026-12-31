"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { flushSync } from "react-dom"
import { isFocusDropped } from "@/lib/focus-return"
import { useRequestJson } from "@/lib/use-submit"
import {
  cleanTaskLabel, mergeTaskDraft, POSTE_TASK_LABEL_MAX, POSTE_TASKS_MAX, taskDraftChanged, taskListProblem,
  type PosteTaskRow, type TaskDraft,
} from "@/lib/poste-tasks"
import { taskListProblemText } from "@/lib/poste-task-text"

/**
 * « Tâches » of a poste (#1928), in « Gérer les postes »: the whole list is edited here, then saved
 * at once. The draft lives in the panel, so that closing « Gérer les postes » keeps it. A task
 * already ticked shows its text without a field: changing it would change what was ticked.
 */

const FIELD = "input w-full min-w-0 py-1"
const SMALL = "min-h-11 sm:min-h-6 text-xs aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
const NEW = "new"

export type TaskEditor = { draft: TaskDraft[]; pending: string; known: PosteTaskRow[] }

export default function RoleTasksForm({ eventId, autoFocus = true, role, index, value, onValueChange, busyRole, onBusyRoleChange, onClose, onSaved, onAnnounce }: {
  eventId:          string
  autoFocus?:       boolean
  role:             string
  /** Position of the role in the panel, for the ids. */
  index:            number
  value:            TaskEditor
  onValueChange:    (value: TaskEditor) => void
  busyRole:         string | null
  onBusyRoleChange: (role: string | null) => void
  /** Closes the form and returns the focus to its « Tâches » button. */
  onClose:          (role: string) => void
  onSaved:          (role: string, tasks: PosteTaskRow[]) => void
  onAnnounce:       (text: string) => void
}) {
  const requestJson = useRequestJson()
  const text = useTranslations("posteSettings")
  const { draft, pending } = value
  const busy = busyRole === role
  const full = draft.length >= POSTE_TASKS_MAX
  const [problem, setProblem] = useState<{ key: string; text: string; live: boolean } | null>(null)
  const [formError, setFormError] = useState("")
  const nextKey = useRef(0)
  const id = (part: string) => `tasks-${index}-${part}`
  const focus = (...parts: string[]) => {
    for (const part of parts) {
      const el = document.getElementById(id(part))
      if (el) { el.focus(); return }
    }
  }
  /** Commits the change at once, so that the focus finds the row where it now is. */
  const change = (next: Partial<TaskEditor>) => flushSync(() => { setProblem(null); setFormError(""); onValueChange({ ...value, ...next }) })

  /** One hearing of the error: an alert when its field already has focus, else its description on focus. */
  function refuse(key: string, text: string) {
    // A ticked task has no field to focus: its error is always an alert.
    const field = document.getElementById(id(key))
    const live = !field || field === document.activeElement
    flushSync(() => setProblem(null))
    flushSync(() => setProblem({ key, text, live }))
    if (!live) focus(key)
  }

  function add() {
    if (busy || full) return
    const found = taskListProblem([...draft.map((t) => t.label), pending])
    // An older row's problem waits for the save: only the new text is judged here.
    if (found && (found.index === draft.length || !pending.trim())) { refuse(NEW, found.index === draft.length ? taskListProblemText(text, found) : text("tasks.empty")); return }
    change({ draft: [...draft, { key: `new-${Date.now()}-${nextKey.current++}`, label: cleanTaskLabel(pending), ticked: false }], pending: "" })
    focus(NEW)
    const number = draft.length + 1
    onAnnounce(text("tasks.added", { number: String(number), max: POSTE_TASKS_MAX }) + (number === POSTE_TASKS_MAX ? ` ${text("tasks.full", { max: POSTE_TASKS_MAX })}` : ""))
  }

  function move(i: number, by: -1 | 1) {
    const to = i + by
    if (busy || to < 0 || to >= draft.length) return
    const next = [...draft]
    ;[next[i], next[to]] = [next[to], next[i]]
    change({ draft: next })
    focus(`${by < 0 ? "up" : "down"}-${draft[i].key}`)
    onAnnounce(text("tasks.moved", { label: draft[i].label, position: String(to + 1), count: String(draft.length) }))
  }

  function remove(i: number) {
    if (busy) return
    change({ draft: draft.filter((_, n) => n !== i) })
    focus(...[draft[i + 1], draft[i - 1]].flatMap((t) => (t ? [`remove-${t.key}`] : [])), NEW)
    onAnnounce(text("tasks.removed", { label: draft[i].label }))
  }

  async function save() {
    if (busyRole) return
    // The text still in « Nouvelle tâche » is saved with the list.
    const rows: { key: string; id?: string; label: string }[] = pending.trim() ? [...draft, { key: NEW, label: pending }] : draft
    const found = taskListProblem(rows.map((t) => t.label))
    if (found) { refuse(rows[found.index]?.key ?? NEW, taskListProblemText(text, found)); return }
    setProblem(null)
    setFormError("")
    onBusyRoleChange(role)
    let conflict: PosteTaskRow[] | null = null
    const outcome = await requestJson<{ tasks: PosteTaskRow[] }>(async () => {
      const res = await fetch(`/api/admin/events/${eventId}/roles/${encodeURIComponent(role)}/tasks`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks: rows.map((t) => ({ ...(t.id ? { id: t.id } : {}), label: t.label })), known: value.known.map(({ id, label }) => ({ id, label })) }),
      })
      if (res.status === 409) {
        const body = await res.clone().json().catch(() => null)
        if (Array.isArray(body?.tasks)) conflict = body.tasks
      }
      return res
    }, text("tasks.failed"))
    onBusyRoleChange(null)
    if (!outcome.ok) {
      flushSync(() => {
        if (conflict) onValueChange({ ...value, draft: mergeTaskDraft(draft, value.known, conflict), known: conflict })
        setFormError(outcome.error)
      })
      // The row being typed in may have gone, or lost its field.
      if (isFocusDropped(document.activeElement)) focus(NEW)
      return
    }
    onSaved(role, outcome.data?.tasks ?? [])
    onClose(role)
    onAnnounce(text("tasks.saved", { role }))
  }

  const errorOf = (key: string) => (problem?.key === key ? problem : null)
  const errorLine = (key: string) => {
    const e = errorOf(key)
    return e && <p id={id(`error-${key}`)} role={e.live ? "alert" : undefined} className="basis-full text-xs text-red-700">{e.text}</p>
  }

  return (
    <form
      id={`tasks-form-${index}`}
      noValidate
      onSubmit={(e) => { e.preventDefault(); void save() }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return
        e.stopPropagation()
        // A typed list is not lost on a key press: « Annuler » drops it.
        if (taskDraftChanged(draft, pending, value.known)) onAnnounce(text("tasks.unsaved"))
        else if (!busy) onClose(role)
      }}
      className="px-3 py-2.5 mt-1 rounded-xl border border-blue-100 bg-blue-50/50"
    >
      <fieldset aria-describedby={id("help")} className="space-y-3">
        <legend className="text-xs font-medium text-gray-700 [overflow-wrap:anywhere]">{text("tasks.title", { role })}</legend>
        <p id={id("help")} className="text-xs text-gray-600">
          {text("tasks.hint", { max: POSTE_TASKS_MAX, length: POSTE_TASK_LABEL_MAX })}
        </p>
        {draft.length > 0 && (
          <ol role="list" className="space-y-2">
            {draft.map((t, i) => {
              const name = t.label.trim() || text("tasks.unnamed", { number: String(i + 1) })
              return (
                <li key={t.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {t.ticked ? (
                    <div className="basis-full sm:basis-0 sm:flex-1 min-w-0">
                      <p className="text-sm text-gray-900 [overflow-wrap:anywhere]">{t.label}</p>
                      <p id={id(`ticked-${t.key}`)} className="text-xs text-gray-600">{text("tasks.checked")}</p>
                    </div>
                  ) : (
                    <div className="basis-full sm:basis-0 sm:flex-1 min-w-0">
                      <label htmlFor={id(t.key)} className="sr-only">{text("tasks.label", { number: String(i + 1), count: String(draft.length) })}</label>
                      <input
                        id={id(t.key)}
                        type="text"
                        maxLength={POSTE_TASK_LABEL_MAX}
                        value={t.label}
                        readOnly={busy}
                        autoFocus={autoFocus && i === 0}
                        onChange={(e) => { setProblem(null); onValueChange({ ...value, draft: draft.map((d) => (d.key === t.key ? { ...d, label: e.target.value } : d)) }) }}
                        aria-invalid={errorOf(t.key) ? true : undefined}
                        aria-describedby={errorOf(t.key) ? id(`error-${t.key}`) : undefined}
                        className={FIELD}
                      />
                    </div>
                  )}
                  <button id={id(`up-${t.key}`)} type="button" onClick={() => move(i, -1)} aria-disabled={busy || i === 0 || undefined} aria-label={text("tasks.up", { name })} className={`${SMALL} text-gray-700 hover:text-gray-900`}>{text("up")}</button>
                  <button id={id(`down-${t.key}`)} type="button" onClick={() => move(i, 1)} aria-disabled={busy || i === draft.length - 1 || undefined} aria-label={text("tasks.down", { name })} className={`${SMALL} text-gray-700 hover:text-gray-900`}>{text("down")}</button>
                  <button id={id(`remove-${t.key}`)} type="button" onClick={() => remove(i)} aria-disabled={busy || undefined} aria-label={text("tasks.remove", { name })} aria-describedby={t.ticked ? id(`ticked-${t.key}`) : undefined} className={`${SMALL} text-red-700 hover:text-red-900`}>{text("takeOut")}</button>
                  {errorLine(t.key)}
                </li>
              )
            })}
          </ol>
        )}
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          <div className="basis-full sm:basis-0 sm:flex-1 min-w-0">
            <label htmlFor={id(NEW)} className="block text-xs font-medium text-gray-700 mb-1">{text("tasks.new")}</label>
            <input
              id={id(NEW)}
              type="text"
              maxLength={POSTE_TASK_LABEL_MAX}
              value={pending}
              readOnly={busy || full}
              autoFocus={autoFocus && (draft.length === 0 || draft[0].ticked)}
              onChange={(e) => { setProblem(null); onValueChange({ ...value, pending: e.target.value }) }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add() } }}
              aria-invalid={errorOf(NEW) ? true : undefined}
              aria-describedby={[errorOf(NEW) && id(`error-${NEW}`), full && id("full")].filter(Boolean).join(" ") || undefined}
              className={FIELD}
            />
          </div>
          <button type="button" onClick={add} aria-disabled={busy || full || undefined} className={`${SMALL} text-blue-700 font-medium hover:text-blue-900 sm:py-1.5`}>{text("tasks.add")}</button>
          {errorLine(NEW)}
          {full && <p id={id("full")} className="basis-full text-xs text-gray-700">{text("tasks.full", { max: POSTE_TASKS_MAX })}</p>}
        </div>
      </fieldset>
      <p role="alert" className={formError ? "mt-2 text-xs text-red-700" : "sr-only"}>{formError}</p>
      <div className="mt-2 flex flex-wrap gap-x-4">
        <button type="submit" aria-disabled={busy || undefined} className={`${SMALL} text-blue-700 font-medium hover:text-blue-900 sm:py-1.5`}>{busy ? text("saving") : text("save")}</button>
        <button type="button" onClick={() => { if (!busy) onClose(role) }} aria-disabled={busy || undefined} className={`${SMALL} text-gray-600 hover:text-gray-900 sm:py-1.5`}>{text("cancel")}</button>
      </div>
    </form>
  )
}

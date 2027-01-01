// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Tasks of a poste (#1928): « Ouvrir la caisse », « Fermer la chambre froide ». The organisers write
 * the list on the poste; the team ticks it for each shift. No option: a poste without a list shows
 * nothing.
 *
 * Who ticks: the people confirmed on that very shift, the organisers and the front desk, from
 * POSTE_TASK_OPENS_MIN minutes before it starts until POSTE_TASK_CLOSES_DAYS days after it ends. A
 * tick is the team's, without a name: it says a task is done, never who did it or did not.
 *
 * Pure and client-safe (no Prisma): poste-tasks-server.ts loads, these functions decide.
 */

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { shiftEndsAt, shiftStartsAt } from "./cancel-deadline"

export const POSTE_TASKS_MAX = 10
export const POSTE_TASK_LABEL_MAX = 100
const POSTE_TASK_OPENS_MIN = 30
export const POSTE_TASK_CLOSES_DAYS = 7

const POSTE_TASK_RECENT_HOURS = 12

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

/** A label as stored: one line, single spaces. */
export const cleanTaskLabel = (raw: string): string => raw.replace(/\s+/g, " ").trim()

/** The first row to correct; the sentence is in poste-task-text.ts. */
export type TaskListProblem = { index: number; code: "tooMany" | "empty" | "tooLong" | "duplicate"; label: string }

/** The first thing wrong with a list, by row; null when it can be saved. */
export function taskListProblem(labels: readonly string[]): TaskListProblem | null {
  if (labels.length > POSTE_TASKS_MAX) return { index: POSTE_TASKS_MAX, code: "tooMany", label: "" }
  const seen = new Set<string>()
  for (const [index, raw] of labels.entries()) {
    const label = cleanTaskLabel(raw)
    if (!label) return { index, code: "empty", label }
    if (label.length > POSTE_TASK_LABEL_MAX) return { index, code: "tooLong", label }
    // Two boxes with the same name could not be told apart.
    const key = label.toLocaleLowerCase("fr")
    if (seen.has(key)) return { index, code: "duplicate", label }
    seen.add(key)
  }
  return null
}

export type StoredTask = { id: string; label: string; position: number; ticked: boolean }
export type TaskInput = { id?: string; label: string }
export type KnownTask = { id: string; label: string }
export type TaskListPlan =
  | { ok: true; create: { label: string; position: number }[]; update: { id: string; label: string; position: number }[]; retire: string[]; remove: string[] }
  | { ok: false; reason: "changed" | "ticked"; taskId?: string }

/**
 * What saving `wanted` over `current` writes. `known`: the list the editor had loaded; one changed by
 * someone else meanwhile (a task, a text, the order) is refused, never overwritten. A task already ticked keeps its text, or
 * the past ticks would change meaning; removed, it is retired rather than deleted.
 */
export function planTaskList(current: readonly StoredTask[], wanted: readonly TaskInput[], known: readonly KnownTask[]): TaskListPlan {
  const byId = new Map(current.map((t) => [t.id, t]))
  const kept = wanted.flatMap((t) => (t.id ? [t.id] : []))
  const same = known.length === current.length && known.every((t, i) => t.id === current[i].id && t.label === current[i].label)
  if (!same || new Set(kept).size !== kept.length || kept.some((id) => !byId.has(id))) return { ok: false, reason: "changed" }
  const create: { label: string; position: number }[] = []
  const update: { id: string; label: string; position: number }[] = []
  for (const [position, input] of wanted.entries()) {
    const label = cleanTaskLabel(input.label)
    if (!input.id) { create.push({ label, position }); continue }
    const before = byId.get(input.id)!
    if (before.ticked && before.label !== label) return { ok: false, reason: "ticked", taskId: before.id }
    if (before.label !== label || before.position !== position) update.push({ id: before.id, label, position })
  }
  const gone = current.filter((t) => !kept.includes(t.id))
  return { ok: true, create, update, retire: gone.filter((t) => t.ticked).map((t) => t.id), remove: gone.filter((t) => !t.ticked).map((t) => t.id) }
}

export type PosteTaskRow = { id: string; label: string; ticked: boolean }
/** A row of the editor: `id` once stored, `key` for React and the element ids. */
export type TaskDraft = { key: string; id?: string; label: string; ticked: boolean }

export const taskDrafts = (rows: readonly PosteTaskRow[]): TaskDraft[] => rows.map((t) => ({ ...t, key: t.id }))

/** Whether the editor holds something not saved, the text of « Nouvelle tâche » included. */
export function taskDraftChanged(draft: readonly TaskDraft[], pending: string, saved: readonly PosteTaskRow[]): boolean {
  return pending.trim() !== "" || draft.length !== saved.length || draft.some((t, i) => t.id !== saved[i].id || cleanTaskLabel(t.label) !== saved[i].label)
}

/**
 * The editor's rows after the server refused them because the list had changed: the current list,
 * with the texts still allowed to change and the new rows as typed. A row removed here comes back:
 * the organiser checks before saving again.
 */
export function mergeTaskDraft(draft: readonly TaskDraft[], loaded: readonly KnownTask[], current: readonly PosteTaskRow[]): TaskDraft[] {
  // Only what was typed here: a text changed elsewhere and untouched here is the current one.
  const before = new Map(loaded.map((t) => [t.id, t.label]))
  const typed = new Map(draft.flatMap((t) => (t.id && t.label !== before.get(t.id) ? [[t.id, t.label] as const] : [])))
  return [...current.map((t) => ({ ...t, key: t.id, label: t.ticked ? t.label : typed.get(t.id) ?? t.label })), ...draft.filter((t) => !t.id)]
}

export type TaskShift = { id: string; roleName: string; date: Date | string; startTime: string; endTime: string }
export type TaskWindow = "before" | "open" | "closed"

/** When a shift's tasks can be ticked, on the organisation's clock. */
export function taskWindow(shift: TaskShift, now: Date, timeZone: string): { state: TaskWindow; opensAt: Date; earlier: boolean } {
  const opensAt = new Date(shiftStartsAt(shift, timeZone).getTime() - POSTE_TASK_OPENS_MIN * MINUTE_MS)
  const sinceEnd = now.getTime() - shiftEndsAt(shift, timeZone).getTime()
  const state = now < opensAt ? "before" : sinceEnd < POSTE_TASK_CLOSES_DAYS * DAY_MS ? "open" : "closed"
  return { state, opensAt, earlier: sinceEnd > POSTE_TASK_RECENT_HOURS * 60 * MINUTE_MS }
}

/**
 * Whether a task is on a shift's list. Ticked there, it stays whatever happens to the list. Else it
 * must still be in the list, and be older than the end of the shift: a new task never appears undone
 * on a shift that is over.
 */
export function taskOnShift(task: { createdAt: Date; retiredAt: Date | null }, shift: TaskShift, timeZone: string, done: boolean): boolean {
  return done || (!task.retiredAt && task.createdAt < shiftEndsAt(shift, timeZone))
}

export type ShiftTaskView = { id: string; label: string; done: boolean }
/** One shift's list, as the personal page and « Jour J » receive it. */
export type ShiftTasksView = {
  shiftId: string
  roleName: string
  label: string
  /** YYYY-MM-DD */
  date: string
  startTime: string
  endTime: string
  state: TaskWindow
  opensAt: string
  /** Over for more than twelve hours: folded away on « Jour J ». */
  earlier: boolean
  tasks: ShiftTaskView[]
}

const dayFormat = (d: Date) => dateText(d, currentLocale(), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })

/** « Bar, samedi 4 juillet, 18:00 à 22:00 », numbered when two shifts would read the same. */
export function shiftTaskHeadings(shifts: readonly ShiftTasksView[], hours: (values: { start: string; end: string }) => string): Map<string, string> {
  const base = shifts.map((s) => `${s.roleName}${s.label && s.label !== s.roleName ? ` (${s.label})` : ""}, ${dayFormat(new Date(`${s.date}T00:00:00Z`))}, ${hours({ start: s.startTime, end: s.endTime })}`)
  return new Map(shifts.map((s, i) => {
    const same = base.filter((b) => b === base[i]).length > 1
    return [s.shiftId, same ? `${base[i]} (${base.slice(0, i + 1).filter((b) => b === base[i]).length})` : base[i]]
  }))
}

/** Labels found on several of the shifts shown: their boxes also say which shift they are for. */
export function repeatedTaskLabels(shifts: readonly ShiftTasksView[]): Set<string> {
  const seen = new Set<string>()
  const twice = new Set<string>()
  for (const { label } of shifts.flatMap((s) => s.tasks)) (seen.has(label) ? twice : seen).add(label)
  return twice
}

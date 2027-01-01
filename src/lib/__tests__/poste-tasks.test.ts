// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, expect, it } from "vitest"
import {
  mergeTaskDraft, planTaskList, repeatedTaskLabels, shiftTaskHeadings, taskDraftChanged, taskListProblem, taskOnShift, taskWindow,
  type ShiftTasksView, type StoredTask,
} from "../poste-tasks"
import { frenchPosteSettings } from "../poste-settings-answer"
import { taskListProblemText } from "../poste-task-text"

const stored = (id: string, label: string, position: number, ticked = false): StoredTask => ({ id, label, position, ticked })
const loaded = (list: StoredTask[]) => list.map(({ id, label }) => ({ id, label }))
const TZ = "Europe/Zurich"
// 4 July 2026, 22:00 to 02:00 in Zurich: 20:00Z to 00:00Z on the 5th.
const night = { id: "s", roleName: "Bar", date: "2026-07-04", startTime: "22:00", endTime: "02:00" }

describe("a poste's list of tasks (#1928)", () => {
  it("names the row that stops the save", () => {
    expect(taskListProblem([])).toBeNull()
    expect(taskListProblem(["Ouvrir", " "])).toMatchObject({ index: 1 })
    expect(taskListProblem(["Fermer la caisse", "fermer  la CAISSE"])).toEqual({ index: 1, code: "duplicate", label: "fermer la CAISSE" })
    expect(taskListProblem(["x".repeat(100)])).toBeNull()
    expect(taskListProblem(["x".repeat(101)])).toMatchObject({ index: 0 })
    expect(taskListProblem(Array.from({ length: 11 }, (_, i) => `T${i}`))).toMatchObject({ index: 10 })
    const said = (labels: string[]) => taskListProblemText(frenchPosteSettings, taskListProblem(labels)!)
    expect(said(["Fermer", "fermer"])).toBe("« fermer » est déjà dans la liste.")
    expect(said([" "])).toBe("Écrivez la tâche ou retirez la ligne.")
    expect(said(["x".repeat(101)])).toBe("Une tâche fait 100 caractères au plus.")
    expect(said(Array.from({ length: 11 }, (_, i) => `T${i}`))).toBe("Un poste a 10 tâches au plus.")
  })

  it("creates, reorders and renames; a ticked task is retired rather than deleted", () => {
    const current = [stored("a", "Ouvrir", 0), stored("b", "Ranger", 1, true), stored("c", "Fermer", 2)]
    expect(planTaskList(current, [{ id: "c", label: " Fermer  tout " }, { label: "Compter" }], loaded(current))).toEqual({
      ok: true, create: [{ label: "Compter", position: 1 }], update: [{ id: "c", label: "Fermer tout", position: 0 }], retire: ["b"], remove: ["a"],
    })
    // A ticked task still moves.
    expect(planTaskList(current, [{ id: "b", label: "Ranger" }, { id: "a", label: "Ouvrir" }, { id: "c", label: "Fermer" }], loaded(current))).toMatchObject({ ok: true, update: [{ id: "b", position: 0 }, { id: "a", position: 1 }] })
  })

  it("refuses a new text on a ticked task, and a list someone else changed", () => {
    const current = [stored("a", "Ouvrir", 0, true)]
    expect(planTaskList(current, [{ id: "a", label: "Fermer" }], loaded(current))).toEqual({ ok: false, reason: "ticked", taskId: "a" })
    expect(planTaskList(current, [], [])).toEqual({ ok: false, reason: "changed" })
    expect(planTaskList(current, [{ id: "a", label: "Ouvrir" }], [{ id: "a", label: "Ouvrir plus tôt" }])).toEqual({ ok: false, reason: "changed" })
    expect(planTaskList(current, [{ id: "other", label: "x" }], loaded(current))).toEqual({ ok: false, reason: "changed" })
    expect(planTaskList(current, [{ id: "a", label: "Ouvrir" }, { id: "a", label: "Ouvrir" }], loaded(current))).toEqual({ ok: false, reason: "changed" })
  })

  it("keeps the typed texts when the list changed meanwhile, but never on a ticked task", () => {
    const before = [{ id: "a", label: "Ouvrir" }, { id: "b", label: "Ranger" }, { id: "d", label: "Clore" }]
    const draft = [{ key: "a", id: "a", label: "Ouvrir tôt", ticked: false }, { key: "b", id: "b", label: "Ranger mieux", ticked: false }, { key: "d", id: "d", label: "Clore", ticked: false }, { key: "new-1", label: "Compter", ticked: false }]
    const current = [{ id: "a", label: "Ouvrir", ticked: false }, { id: "b", label: "Ranger", ticked: true }, { id: "d", label: "Fermer", ticked: false }]
    expect(mergeTaskDraft(draft, before, current).map((t) => t.label)).toEqual(["Ouvrir tôt", "Ranger", "Fermer", "Compter"])
  })

  it("refuses a list whose order changed meanwhile", () => {
    const current = [stored("a", "Ouvrir", 0), stored("b", "Fermer", 1)]
    expect(planTaskList(current, [{ id: "a", label: "Ouvrir" }], loaded([current[1], current[0]]))).toEqual({ ok: false, reason: "changed" })
  })

  it("knows whether something is left to save", () => {
    const saved = [{ id: "a", label: "Ouvrir", ticked: false }]
    const draft = [{ key: "a", id: "a", label: "Ouvrir ", ticked: false }]
    expect(taskDraftChanged(draft, " ", saved)).toBe(false)
    expect(taskDraftChanged(draft, "Fermer", saved)).toBe(true)
    expect(taskDraftChanged([], "", saved)).toBe(true)
  })
})

describe("when a shift's tasks can be ticked (#1928)", () => {
  const at = (iso: string) => taskWindow(night, new Date(iso), TZ)
  it("opens 30 minutes before a night shift and closes 7 days after its end, on the organisation's clock", () => {
    expect(at("2026-07-04T19:29:59Z").state).toBe("before")
    expect(at("2026-07-04T19:29:59Z").opensAt.toISOString()).toBe("2026-07-04T19:30:00.000Z")
    expect(at("2026-07-04T19:30:00Z").state).toBe("open")
    expect(at("2026-07-11T23:59:59Z").state).toBe("open")
    expect(at("2026-07-12T00:00:00Z").state).toBe("closed")
  })
  it("folds a shift away 12 hours after its end", () => {
    expect(at("2026-07-05T12:00:00Z").earlier).toBe(false)
    expect(at("2026-07-05T12:00:01Z").earlier).toBe(true)
  })
  it("never adds a task to a shift already over, and keeps a removed one only where it is ticked", () => {
    const on = (createdAt: string, retired: boolean, done: boolean) => taskOnShift({ createdAt: new Date(createdAt), retiredAt: retired ? new Date("2026-07-04T21:00:00Z") : null }, night, TZ, done)
    expect(on("2026-07-04T23:00:00Z", false, false)).toBe(true)
    expect(on("2026-07-05T00:00:00Z", false, false)).toBe(false)
    expect(on("2026-07-01T00:00:00Z", true, false)).toBe(false)
    expect(on("2026-07-01T00:00:00Z", true, true)).toBe(true)
  })
})

describe("names of the lists (#1928)", () => {
  const view = (shiftId: string, over: Partial<ShiftTasksView> = {}): ShiftTasksView => ({
    shiftId, roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "18:00", endTime: "22:00", state: "open", opensAt: "", earlier: false, tasks: [{ id: "a", label: "Ouvrir", done: false }], ...over,
  })
  it("says the poste, the day and the hours, and numbers two identical shifts", () => {
    expect([...shiftTaskHeadings([view("1"), view("2"), view("3", { label: "Équipe B" })], (values) => textsOf("dayOf")("tasks.hours", values)).values()]).toEqual([
      "Bar, samedi 4 juillet, 18:00 à 22:00 (1)", "Bar, samedi 4 juillet, 18:00 à 22:00 (2)", "Bar (Équipe B), samedi 4 juillet, 18:00 à 22:00",
    ])
  })
  it("finds the labels shown on several shifts", () => {
    expect([...repeatedTaskLabels([view("1"), view("2"), view("3", { tasks: [{ id: "b", label: "Fermer", done: false }] })])]).toEqual(["Ouvrir"])
  })
})

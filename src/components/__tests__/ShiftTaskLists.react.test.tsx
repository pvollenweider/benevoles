/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@/i18n/testing-render"
import TeamShiftTaskLists from "../admin/TeamShiftTaskLists"
import MyShiftTaskLists from "../public/MyShiftTaskLists"

const fetchMock = vi.fn()
const answer = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body })
const shift = (over = {}) => ({
  shiftId: "s1", roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "18:00", endTime: "22:00", state: "open", opensAt: "2026-07-04T15:30:00.000Z", earlier: false,
  tasks: [{ id: "a", label: "Ouvrir la caisse", done: false }, { id: "b", label: "Ranger", done: true }], ...over,
})
const show = (voice: "mine" | "team" = "mine", props = {}) => render(voice === "mine" ? <MyShiftTaskLists url="/api/tasks" timeZone="Europe/Zurich" {...props} /> : <TeamShiftTaskLists url="/api/tasks" timeZone="Europe/Zurich" {...props} />)
const open = () => screen.findByRole("checkbox", { name: "Ouvrir la caisse" })

describe("ShiftTaskLists (#1928)", () => {
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock) })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("shows nothing without a list, or when it cannot be read", async () => {
    fetchMock.mockResolvedValue(answer({ shifts: [] }))
    show()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(screen.queryByRole("heading")).toBeNull()
  })

  it("ticks at once, saves the wanted state, says so and keeps the focus on the box", async () => {
    fetchMock.mockResolvedValueOnce(answer({ shifts: [shift()] })).mockResolvedValueOnce(answer({ done: true }))
    show()
    const box = await open()
    box.focus()
    fireEvent.click(box)
    expect(box).toBeChecked()
    fireEvent.click(box) // Ignored while the first press is being saved.
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Enregistré."))
    expect(box).toBeChecked()
    expect(box).toHaveFocus()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ shiftId: "s1", taskId: "a", done: true })
  })

  it("puts the box back when the save fails, with the reason linked to it", async () => {
    fetchMock.mockResolvedValueOnce(answer({ shifts: [shift()] })).mockRejectedValueOnce(new Error("offline"))
    show()
    const box = await open()
    fireEvent.click(box)
    await waitFor(() => expect(box).not.toBeChecked())
    expect(box).toHaveAccessibleDescription("Impossible d'enregistrer « Ouvrir la caisse ». La case reste décochée. Réessaie.")
  })

  it("reads the list again when a task was removed meanwhile, and focuses the shift", async () => {
    fetchMock.mockResolvedValueOnce(answer({ shifts: [shift()] }))
      .mockResolvedValueOnce(answer({ error: "Cette tâche a été retirée de la liste.", code: "no_task" }, 409))
      .mockResolvedValueOnce(answer({ shifts: [shift({ tasks: [{ id: "b", label: "Ranger", done: true }] })] }))
    show()
    const box = await open()
    box.focus()
    fireEvent.click(box)
    await waitFor(() => expect(screen.getByText("Cette tâche a été retirée de la liste.")).toHaveAttribute("role", "alert"))
    expect(screen.queryByRole("checkbox", { name: "Ouvrir la caisse" })).toBeNull()
    expect(screen.getByRole("heading", { level: 3 })).toHaveFocus()
  })

  it("lists a shift to come as text, with the time from which it can be ticked", async () => {
    fetchMock.mockResolvedValue(answer({ shifts: [shift({ state: "before" })] }))
    show()
    expect(await screen.findByText(/Tu pourras cocher à partir du/)).toHaveTextContent("17h30")
    expect(screen.queryByRole("checkbox")).toBeNull()
    expect(screen.getByRole("list")).toHaveTextContent("Ouvrir la caisse")
  })

  it("tells apart the same task on two shifts", async () => {
    fetchMock.mockResolvedValue(answer({ shifts: [shift(), shift({ shiftId: "s2", date: "2026-07-05" })] }))
    show()
    expect(await screen.findByRole("checkbox", { name: "Ouvrir la caisse, Bar, dimanche 5 juillet, 18:00 à 22:00" })).toBeInTheDocument()
  })

  it("on « Jour J », counts what is not ticked, folds older shifts away and refreshes", async () => {
    fetchMock.mockResolvedValue(answer({ shifts: [shift(), shift({ shiftId: "s2", roleName: "Caisse", earlier: true, tasks: [{ id: "c", label: "Compter", done: true }] })] }))
    show("team")
    expect(await screen.findByText("Non cochées : 1 sur 2.")).toBeInTheDocument()
    expect(screen.getByText("Créneaux terminés des 7 derniers jours (1)").closest("details")).not.toHaveAttribute("open")
    fireEvent.click(screen.getByRole("button", { name: "Actualiser les tâches" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Tâches actualisées."))
  })

  it("keeps the focus in the page when a refresh finds no list any more", async () => {
    fetchMock.mockResolvedValueOnce(answer({ shifts: [shift()] })).mockResolvedValueOnce(answer({ shifts: [] }))
    show("team")
    await open()
    const refresh = screen.getByRole("button", { name: "Actualiser les tâches" })
    refresh.focus()
    fireEvent.click(refresh)
    await waitFor(() => expect(document.getElementById("shift-tasks-team")).toHaveFocus())
  })

  it("reads the lists again after a save, when the registrations changed during it", async () => {
    let answerPost: (r: unknown) => void = () => {}
    fetchMock.mockResolvedValueOnce(answer({ shifts: [shift(), shift({ shiftId: "s2", roleName: "Caisse", tasks: [{ id: "c", label: "Compter", done: false }] })] }))
      .mockReturnValueOnce(new Promise((r) => { answerPost = r }))
      .mockResolvedValue(answer({ shifts: [shift({ tasks: [{ id: "a", label: "Ouvrir la caisse", done: true }] })] }))
    const view = show()
    fireEvent.click(await open())
    view.rerender(<MyShiftTaskLists url="/api/tasks" timeZone="Europe/Zurich" refreshKey={1} />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    answerPost(answer({ done: true }))
    await waitFor(() => expect(screen.queryByRole("checkbox", { name: "Compter" })).toBeNull())
    expect(await open()).toBeChecked()
  })

  it("does not refresh while a box is being saved", async () => {
    let answerPost: (r: unknown) => void = () => {}
    fetchMock.mockResolvedValueOnce(answer({ shifts: [shift()] })).mockReturnValueOnce(new Promise((r) => { answerPost = r }))
    show("team")
    const box = await open()
    fireEvent.click(box)
    fireEvent.click(screen.getByRole("button", { name: "Actualiser les tâches" }))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    answerPost(answer({ done: true }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Actualiser les tâches" })).not.toHaveAttribute("aria-disabled"))
    expect(box).toBeChecked()
  })

  it("hands over to the board when the front desk's access ended", async () => {
    fetchMock.mockResolvedValue(answer({ error: "Accès refusé" }, 403))
    const onForbidden = vi.fn()
    show("team", { onForbidden })
    await waitFor(() => expect(onForbidden).toHaveBeenCalled())
  })
})

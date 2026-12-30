/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useState } from "react"
import RoleManagerPanel from "../admin/shifts/RoleManagerPanel"
import type { RawShift } from "../admin/shifts/types"

const fetchMock = vi.fn()
const onAnnounce = vi.fn()
const noop = () => {}
const shift = (id: string, roleName: string): RawShift => ({ id, roleName, label: roleName, date: "2026-07-04", startTime: "10:00", endTime: "12:00", capacity: 2, status: "open", registrationCount: 0, displayOrder: 0 })
const saved = [{ id: "a", label: "Ouvrir", ticked: false }, { id: "b", label: "Ranger", ticked: true }]

function Harness({ tasks = saved }: { tasks?: typeof saved }) {
  const [shifts, setShifts] = useState([shift("s1", "Bar"), shift("s2", "Accueil")])
  const [roles, setRoles] = useState(["Bar", "Accueil"])
  return <RoleManagerPanel open panelId="p" eventId="evt-1" shifts={shifts} setShifts={setShifts} roles={roles} setRoles={setRoles} initialTasks={[{ roleName: "Bar", tasks }]}
    onClose={noop} onAnnounce={onAnnounce} onRequestDelete={noop} onDeletingChange={noop} onDeleteError={noop} onRoleDeleted={noop} />
}
const button = (name: string) => screen.getByRole("button", { name })
const field = () => screen.getByLabelText("Nouvelle tâche")
const open = (tasks?: typeof saved) => { render(<Harness tasks={tasks} />); fireEvent.click(button(`Tâches : ${tasks?.length ?? 2}, poste « Bar »`)) }
const reply = (body: unknown, status = 200) => { const r = { ok: status < 400, status, json: async () => body, clone: () => r }; return r }

describe("« Tâches » of a poste in « Gérer les postes » (#1928)", () => {
  beforeEach(() => { fetchMock.mockReset(); onAnnounce.mockReset(); vi.stubGlobal("fetch", fetchMock) })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("has no « Tâches » button on an activity, which has none (#2049)", () => {
    render(<RoleManagerPanel open panelId="p" eventId="evt-1" shifts={[shift("s1", "Bar")]} setShifts={noop} roles={["Bar"]} setRoles={noop} initialTasks={null}
      onClose={noop} onAnnounce={onAnnounce} onRequestDelete={noop} onDeletingChange={noop} onDeleteError={noop} onRoleDeleted={noop} />)
    expect(screen.queryByRole("button", { name: /^Tâches/ })).toBeNull()
    expect(screen.queryByText(/liste de tâches/)).toBeNull()
    expect(button("Renommer le poste Bar")).toBeInTheDocument()
  })

  it("says when a poste has no task, and opens on the first field", () => {
    open()
    expect(button("Tâches : aucune, poste « Accueil »")).toHaveTextContent("Tâches")
    expect(screen.getByRole("group", { name: "Tâches du poste « Bar »" })).toBeInTheDocument()
    expect(screen.getByLabelText("Tâche 1 sur 2")).toHaveFocus()
    // A ticked task has no field: its text cannot change.
    expect(screen.queryByLabelText("Tâche 2 sur 2")).toBeNull()
    expect(button("Retirer la tâche « Ranger »")).toHaveAccessibleDescription(/Déjà cochée/)
  })

  it("adds with Enter, moves and removes, focus following, then saves the whole list in one request", async () => {
    fetchMock.mockResolvedValue(reply({ tasks: [{ id: "b", label: "Ranger", ticked: true }, { id: "n", label: "Fermer", ticked: false }] }))
    open()
    fireEvent.change(field(), { target: { value: " Fermer " } })
    fireEvent.keyDown(field(), { key: "Enter" })
    expect(onAnnounce).toHaveBeenLastCalledWith("Tâche ajoutée, 3 sur 10.")
    expect(field()).toHaveFocus()
    fireEvent.click(button("Monter la tâche « Ranger »"))
    expect(onAnnounce).toHaveBeenLastCalledWith("Tâche « Ranger » en position 1 sur 3.")
    expect(button("Monter la tâche « Ranger »")).toHaveFocus()
    expect(button("Monter la tâche « Ranger »")).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(button("Retirer la tâche « Ouvrir »"))
    expect(button("Retirer la tâche « Fermer »")).toHaveFocus()
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(button("Enregistrer"))
    await waitFor(() => expect(button("Tâches : 2, poste « Bar »")).toHaveFocus())
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/admin/events/evt-1/roles/Bar/tasks")
    expect(JSON.parse(init.body)).toEqual({ tasks: [{ id: "b", label: "Ranger" }, { label: "Fermer" }], known: [{ id: "a", label: "Ouvrir" }, { id: "b", label: "Ranger" }] })
    expect(onAnnounce).toHaveBeenLastCalledWith("Tâches du poste « Bar » enregistrées.")
  })

  it("saves the text still in « Nouvelle tâche »", async () => {
    fetchMock.mockResolvedValue(reply({ tasks: saved }))
    open()
    fireEvent.change(field(), { target: { value: "Fermer" } })
    fireEvent.click(button("Enregistrer"))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).tasks).toHaveLength(3)
  })

  it("stops on an empty or a repeated task and focuses it", () => {
    open()
    fireEvent.change(screen.getByLabelText("Tâche 1 sur 2"), { target: { value: " " } })
    fireEvent.click(button("Enregistrer"))
    expect(screen.getByLabelText("Tâche 1 sur 2")).toHaveAccessibleDescription("Écrivez la tâche ou retirez la ligne.")
    fireEvent.change(screen.getByLabelText("Tâche 1 sur 2"), { target: { value: "Ouvrir" } })
    fireEvent.change(field(), { target: { value: "ranger" } })
    fireEvent.click(button("Ajouter la tâche"))
    expect(field()).toHaveAccessibleDescription("« ranger » est déjà dans la liste.")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("says aloud a repeated task that has no field", () => {
    open()
    fireEvent.change(screen.getByLabelText("Tâche 1 sur 2"), { target: { value: "Ranger" } })
    fireEvent.click(button("Enregistrer"))
    expect(screen.getByText("« Ranger » est déjà dans la liste.")).toHaveAttribute("role", "alert")
  })

  it("keeps what was typed when the form is folded, until « Annuler »", () => {
    open()
    fireEvent.change(field(), { target: { value: "Fermer" } })
    fireEvent.click(button("Tâches : 2, poste « Bar »"))
    fireEvent.click(button("Tâches : aucune, poste « Accueil »"))
    fireEvent.click(button("Tâches : 2, poste « Bar »"))
    expect(field()).toHaveValue("Fermer")
    fireEvent.click(button("Annuler"))
    fireEvent.click(button("Tâches : 2, poste « Bar »"))
    expect(field()).toHaveValue("")
  })

  it("stops adding at ten", () => {
    open(Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, label: `Tâche n° ${i}`, ticked: false })))
    expect(field()).toHaveAttribute("readonly")
    expect(field()).toHaveAccessibleDescription("Maximum de 10 tâches atteint.")
    expect(button("Ajouter la tâche")).toHaveAttribute("aria-disabled", "true")
  })

  it("keeps what was typed when the list changed elsewhere, then saves over the current one", async () => {
    fetchMock.mockResolvedValueOnce(reply({ error: "La liste a changé entre-temps.", code: "changed", tasks: [{ id: "a", label: "Ouvrir", ticked: true }] }, 409))
      .mockResolvedValueOnce(reply({ tasks: [] }))
    open()
    fireEvent.change(field(), { target: { value: "Fermer" } })
    fireEvent.keyDown(field(), { key: "Enter" })
    fireEvent.click(button("Enregistrer"))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("La liste a changé entre-temps."))
    expect(button("Retirer la tâche « Fermer »")).toBeInTheDocument()
    fireEvent.click(button("Enregistrer"))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ tasks: [{ id: "a", label: "Ouvrir" }, { label: "Fermer" }], known: [{ id: "a", label: "Ouvrir" }] })
  })

  it("closes on Escape only when nothing is left to save", () => {
    open()
    fireEvent.change(field(), { target: { value: "x" } })
    fireEvent.keyDown(field(), { key: "Escape" })
    expect(field()).toBeInTheDocument()
    expect(onAnnounce).toHaveBeenLastCalledWith(expect.stringContaining("ne sont pas enregistrés"))
    fireEvent.change(field(), { target: { value: "" } })
    fireEvent.keyDown(field(), { key: "Escape" })
    expect(button("Tâches : 2, poste « Bar »")).toHaveFocus()
  })
})

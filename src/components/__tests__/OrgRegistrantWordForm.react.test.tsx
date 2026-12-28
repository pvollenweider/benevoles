// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import OrgRegistrantWordForm from "@/components/admin/OrgRegistrantWordForm"
import { RegistrantWordProvider } from "@/components/public/RegistrantWordContext"
import { RosterSummary } from "@/components/public/RosterName"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

const fetchMock = vi.fn()
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", fetchMock) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const save = () => screen.getByRole("button", { name: "Enregistrer" })

describe("OrgRegistrantWordForm (#1919)", () => {
  it("offers the two words in a described group, each with its example", () => {
    render(<OrgRegistrantWordForm initialValue="benevole" />)
    expect(screen.getByRole("group", { name: "Comment appeler les personnes qui s'inscrivent" })).toHaveAccessibleDescription(/convention des bénévoles garde son nom/)
    expect(screen.getByRole("radio", { name: "Bénévole (par défaut)" })).toBeChecked()
    const membre = screen.getByRole("radio", { name: "Membre" })
    expect(membre).not.toBeChecked()
    expect(membre).toHaveAccessibleDescription(/« Membre anonyme »/)
  })

  it("saves with the button only, says so and keeps the focus on it", async () => {
    let answer!: (r: Response) => void
    fetchMock.mockReturnValue(new Promise<Response>((r) => { answer = r }))
    render(<OrgRegistrantWordForm initialValue="benevole" />)
    fireEvent.click(screen.getByRole("radio", { name: "Membre" }))
    expect(fetchMock).not.toHaveBeenCalled()
    save().focus()
    fireEvent.click(save())
    fireEvent.click(save())
    expect(save()).toHaveAttribute("aria-disabled", "true")
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ registrantWord: "membre" })
    answer(Response.json({}))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Paramètre enregistré."))
    expect(save()).toHaveFocus()
    expect(refresh).toHaveBeenCalled()
  })

  it("says a refusal or a lost connection, and keeps the choice", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: "Choisissez." }, { status: 400 })).mockRejectedValueOnce(new Error("offline"))
    render(<OrgRegistrantWordForm initialValue="benevole" />)
    fireEvent.click(screen.getByRole("radio", { name: "Membre" }))
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Choisissez."))
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Vérifiez votre connexion"))
    expect(screen.getByRole("radio", { name: "Membre" })).toBeChecked()
  })
})

describe("public cards (#1919)", () => {
  it("take the word from the page, « bénévole » without one", () => {
    const entry = { names: ["Aline M."], othersCount: 2 } as never
    const { container, rerender } = render(<RosterSummary entry={entry} own={false} />)
    expect(container).toHaveTextContent("2 autres bénévoles")
    rerender(<RegistrantWordProvider value="membre"><RosterSummary entry={entry} own={false} /></RegistrantWordProvider>)
    expect(container).toHaveTextContent("2 autres membres")
    expect(container).not.toHaveTextContent("bénévole")
  })
})

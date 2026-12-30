// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import EventForm from "@/components/admin/EventForm"
import EventKindOption from "@/components/admin/EventKindOption"
import OrgEventKindDefaultForm from "@/components/admin/OrgEventKindDefaultForm"
import PublicFooter from "@/components/PublicFooter"
import { messagesFor } from "@/i18n/messages"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))
const fetchMock = vi.fn()
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", fetchMock) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const radio = (name: string) => screen.getByRole("radio", { name })
const button = (name: string) => screen.getByRole("button", { name })

describe("EventKindOption (#2049)", () => {
  it("explains the change before it is made, then saves and says so", async () => {
    fetchMock.mockResolvedValue(Response.json({}))
    render(<EventKindOption eventId="evt-1" initialKind="benevolat" />)
    expect(radio("Bénévolat")).toBeChecked()
    expect(radio("Activité")).toHaveAccessibleDescription(/un cours, un atelier/)
    fireEvent.click(radio("Activité"))
    fireEvent.click(button("Enregistrer le type"))
    expect(fetchMock).not.toHaveBeenCalled()
    const dialog = screen.getByRole("dialog", { name: "Passer cet événement en « Activité » ?" })
    expect(within(dialog).getByText("la convention des bénévoles")).toBeInTheDocument()
    expect(dialog).toHaveTextContent("personne ne reçoit d'email")
    fireEvent.click(within(dialog).getByRole("button", { name: "Passer en « Activité »" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Type enregistré : « Activité »."))
    expect(fetchMock.mock.calls[0][0]).toBe("/api/admin/events/evt-1")
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ kind: "activite" })
    expect(refresh).toHaveBeenCalled()
  })

  it("goes back to the saved kind when the change is given up", () => {
    render(<EventKindOption eventId="evt-1" initialKind="activite" />)
    fireEvent.click(radio("Bénévolat"))
    fireEvent.click(button("Enregistrer le type"))
    fireEvent.click(button("Garder « Activité »"))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(radio("Activité")).toBeChecked()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("asks nothing when the kind is the saved one", async () => {
    render(<EventKindOption eventId="evt-1" initialKind="benevolat" />)
    fireEvent.click(button("Enregistrer le type"))
    expect(screen.queryByRole("dialog")).toBeNull()
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Cet événement est déjà en « Bénévolat »."))
  })

  it("keeps the dialog open with the reason when it fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"))
    render(<EventKindOption eventId="evt-1" initialKind="benevolat" />)
    fireEvent.click(radio("Activité"))
    fireEvent.click(button("Enregistrer le type"))
    fireEvent.click(button("Passer en « Activité »"))
    expect(await screen.findByText("La connexion a échoué : rien n'a été changé. Réessayez.")).toBeInTheDocument()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })
})

describe("OrgEventKindDefaultForm (#2049)", () => {
  it("saves with the button only", async () => {
    fetchMock.mockResolvedValue(Response.json({}))
    render(<OrgEventKindDefaultForm initialValue="benevolat" />)
    expect(screen.getByRole("group", { name: "Type des nouveaux événements" })).toHaveAccessibleDescription(/événements existants ne changent pas/)
    fireEvent.click(radio("Activité"))
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(button("Enregistrer"))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Paramètre enregistré."))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ eventKindDefault: "activite" })
  })
})

describe("EventForm (#2049)", () => {
  it("offers the kind at the creation, starting from the organisation's default", () => {
    render(<EventForm initialData={{ kind: "activite" }} />)
    expect(screen.getByRole("group", { name: "Type d'événement" })).toBeInTheDocument()
    expect(radio("Activité")).toBeChecked()
  })

  it("leaves it to its own card once the event exists", () => {
    render(<EventForm initialData={{ id: "evt-1", title: "Yoga" }} />)
    expect(screen.queryByRole("group", { name: "Type d'événement" })).toBeNull()
  })
})

describe("the footer of an activity's page", () => {
  it("leads to the guide for a course", () => {
    render(<PublicFooter texts={messagesFor("fr", "activite").footer} />)
    expect(screen.getByRole("link", { name: "Guide d'inscription" })).toHaveAttribute("href", "/doc/s-inscrire-a-un-cours")
  })
})

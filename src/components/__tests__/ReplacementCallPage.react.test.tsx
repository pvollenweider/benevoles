/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsIn } from "@/i18n/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import ReplacementCallPage from "../public/ReplacementCallPage"
import type { ReplacementDetails } from "@/lib/replacement-call"

const details: ReplacementDetails = {
  eventTitle: "Fête du village", poste: "Bar", day: "Samedi 4 juillet", hours: { start: "14h", end: "18h", nextDay: false },
  place: "Salle des fêtes", requiresApproval: false, convention: null,
}
const convention = { text: "Texte de la convention", hash: "h1" }
const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body })

describe("ReplacementCallPage (#1927)", () => {
  const fetchMock = vi.fn()
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock) })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })
  const show = (over: Partial<ReplacementDetails> = {}, state: Parameters<typeof ReplacementCallPage>[0]["state"] = "open") =>
    render(<ReplacementCallPage token="tok" state={state} details={{ ...details, ...over }} contact="asso@example.org" organizationName="Les Amis du Parc" siteContact={null} />, { wrapper: textsIn("fr") })
  const h1 = (name: string) => screen.findByRole("heading", { level: 1, name })
  const sent = () => JSON.parse(fetchMock.mock.calls[0][1].body)

  it("shows the shift and sends nothing on opening", () => {
    show()
    expect(screen.getByText("Samedi 4 juillet")).toBeInTheDocument()
    expect(screen.getByText("Salle des fêtes")).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("takes the place, then focuses the outcome and names the tab", async () => {
    fetchMock.mockResolvedValue(answer(200, { status: "active" }))
    show()
    fireEvent.click(screen.getByRole("button", { name: "Prendre la place" }))
    expect(await h1("La place est à toi")).toHaveFocus()
    expect(document.title).toBe("La place est à toi")
    expect(fetchMock.mock.calls[0][0]).toBe("/api/public/remplacement/tok")
    expect(sent()).toEqual({ action: "accept", conventionHash: null })
    expect(screen.queryByRole("button", { name: "Prendre la place" })).toBeNull()
  })

  it("asks for the place on a shift under approval", async () => {
    fetchMock.mockResolvedValue(answer(200, { status: "requested" }))
    show({ requiresApproval: true })
    fireEvent.click(screen.getByRole("button", { name: "Demander la place" }))
    expect(await h1("Demande envoyée")).toHaveFocus()
  })

  it("sends one request on a double click", async () => {
    fetchMock.mockResolvedValue(answer(200, { status: "active" }))
    show()
    const button = screen.getByRole("button", { name: "Prendre la place" })
    fireEvent.click(button)
    fireEvent.click(button)
    await h1("La place est à toi")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("wants the convention accepted first, then sends the text that was shown", async () => {
    fetchMock.mockResolvedValue(answer(200, { status: "active" }))
    show({ convention })
    fireEvent.click(screen.getByRole("button", { name: "Prendre la place" }))
    const box = screen.getByRole("checkbox", { name: /J'ai lu et j'accepte la convention des bénévoles/ })
    expect(await screen.findByText("Coche la case pour accepter la convention.")).toBeInTheDocument()
    expect(box).toHaveFocus()
    expect(box).toBeInvalid()
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "convention des bénévoles" }))
    expect(screen.getByText("Texte de la convention")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "J'ai lu et j'accepte" }))
    expect(box).toBeChecked()
    expect(box).not.toBeInvalid()
    fireEvent.click(screen.getByRole("button", { name: "Prendre la place" }))
    await h1("La place est à toi")
    expect(sent()).toEqual({ action: "accept", conventionHash: "h1" })
  })

  it.each([
    ["full", "La place n'est plus libre"],
    ["waitlist", "La place n'est plus libre"],
    ["closed", "Ce créneau n'est plus disponible"],
  ])("replaces the page on « %s »", async (reason, heading) => {
    fetchMock.mockResolvedValue(answer(409, { reason }))
    show()
    fireEvent.click(screen.getByRole("button", { name: "Prendre la place" }))
    expect(await h1(heading)).toHaveFocus()
  })

  it("says why the person can't, and who to write to", async () => {
    fetchMock.mockResolvedValue(answer(409, { reason: "overlap" }))
    show()
    fireEvent.click(screen.getByRole("button", { name: "Prendre la place" }))
    expect(await h1("Tu ne peux pas prendre cette place")).toHaveFocus()
    expect(screen.getByText("Tu as déjà un autre créneau à ce moment-là.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "asso@example.org" })).toHaveAttribute("href", "mailto:asso@example.org")
  })

  it.each([
    ["the network fails", () => Promise.reject(new Error("offline")), /n'est peut-être pas passée/],
    ["the server fails", () => Promise.resolve(answer(500, null)), /n'est peut-être pas passée/],
    ["there were too many attempts", () => Promise.resolve(answer(429, {})), /Attends une heure/],
    ["several people answer at once", () => Promise.resolve(answer(409, { reason: "busy" })), /en même temps/],
  ])("keeps the form when %s", async (_name, reply, text) => {
    fetchMock.mockImplementation(reply)
    show()
    fireEvent.click(screen.getByRole("button", { name: "Prendre la place" }))
    await waitFor(() => expect(screen.getAllByRole("alert").some((a) => text.test(a.textContent ?? ""))).toBe(true))
    expect(screen.getByRole("button", { name: "Prendre la place" })).toBeInTheDocument()
  })

  it("ends the calls after a confirmation, and « Annuler » gives the focus back", async () => {
    fetchMock.mockResolvedValue(answer(200, { stopped: true }))
    show()
    fireEvent.click(screen.getByRole("button", { name: "Je ne veux plus recevoir ces propositions" }))
    expect(screen.getByText(/Tes inscriptions ne changent pas/)).toHaveFocus()
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }))
    expect(screen.getByRole("button", { name: "Je ne veux plus recevoir ces propositions" })).toHaveFocus()
    fireEvent.click(screen.getByRole("button", { name: "Je ne veux plus recevoir ces propositions" }))
    fireEvent.click(screen.getByRole("button", { name: "Ne plus en recevoir" }))
    expect(await h1("Tu ne recevras plus ces propositions")).toHaveFocus()
    expect(sent()).toEqual({ action: "stop" })
  })

  it("never says the calls are stopped when the link no longer counts", async () => {
    fetchMock.mockResolvedValue(answer(404, { reason: "not_in_pool" }))
    show()
    fireEvent.click(screen.getByRole("button", { name: "Je ne veux plus recevoir ces propositions" }))
    fireEvent.click(screen.getByRole("button", { name: "Ne plus en recevoir" }))
    expect(await h1("Ce lien ne fonctionne plus")).toHaveFocus()
  })

  it("keeps the confirmation open while the request to stop is on its way", () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    show()
    fireEvent.click(screen.getByRole("button", { name: "Je ne veux plus recevoir ces propositions" }))
    fireEvent.click(screen.getByRole("button", { name: "Ne plus en recevoir" }))
    const cancel = screen.getByRole("button", { name: "Annuler" })
    expect(cancel).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(cancel)
    expect(cancel).toBeInTheDocument()
  })

  it.each(["full", "closed", "active", "requested", "pending"] as const)("offers the way out, not the place, when it opens on « %s »", (state) => {
    show({}, state)
    expect(screen.queryByRole("button", { name: /la place/ })).toBeNull()
    expect(screen.getByRole("button", { name: "Je ne veux plus recevoir ces propositions" })).toBeInTheDocument()
  })

  it("shows nothing of the event for a dead link", () => {
    render(<ReplacementCallPage token="tok" state="gone" details={null} contact={null} organizationName={null} siteContact={null} />, { wrapper: textsIn("fr") })
    expect(screen.getByRole("heading", { level: 1, name: "Ce lien ne fonctionne plus" })).toBeInTheDocument()
    expect(screen.queryByRole("button")).toBeNull()
  })
})

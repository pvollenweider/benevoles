/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup, waitFor } from "@/i18n/testing-render"

import TeamCalendarCard from "../admin/TeamCalendarCard"
import teamCalendar from "../../../messages/fr/account/team-calendar.json"

// « Agenda de l'organisation » on « Mon compte » (#1938).
const A1 = { https: "https://montvert.benevol.app/api/public/mes-inscriptions/equipe/cmadm-1aaa/calendar.ics", webcal: "webcal://montvert.benevol.app/api/public/mes-inscriptions/equipe/cmadm-1aaa/calendar.ics" }
const A2 = { https: A1.https.replace("1aaa", "1bbb"), webcal: A1.webcal.replace("1aaa", "1bbb") }

const fetchMock = vi.fn()
const answer = (status: number, body: unknown) => fetchMock.mockResolvedValueOnce({ ok: status < 400, status, json: async () => body })

describe("TeamCalendarCard", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock)
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { cb(0); return 0 })
  })
  afterEach(() => {
    cleanup()
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it("creates the address, then shows the subscription and moves focus to it", async () => {
    render(<TeamCalendarCard initialAddress={null} />)
    expect(screen.getByRole("region", { name: "Agenda de l'organisation" })).toBeInTheDocument()
    answer(200, { address: A1 })
    fireEvent.click(screen.getByRole("button", { name: "Créer l'adresse de l'agenda" }))
    const link = await screen.findByRole("link", { name: "S'abonner avec l'agenda de cet appareil" })
    expect(link).toHaveAttribute("href", A1.webcal)
    await waitFor(() => expect(link).toHaveFocus())
    expect(screen.getByText(A1.https)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/account/calendar-feed", expect.objectContaining({ method: "POST", body: JSON.stringify({ action: "create" }) }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(teamCalendar.done.create))
  })

  it("asks a second time before a new address, cancels back to the button, then renews", async () => {
    render(<TeamCalendarCard initialAddress={A1} />)
    fireEvent.click(screen.getByRole("button", { name: "Nouvelle adresse" }))
    expect(screen.getByText(/L'adresse actuelle cessera de fonctionner/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus())
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Nouvelle adresse" })).toHaveFocus())
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Nouvelle adresse" }))
    answer(200, { address: A2 })
    fireEvent.click(screen.getByRole("button", { name: "Confirmer : nouvelle adresse" }))
    await screen.findByText(A2.https)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(teamCalendar.done.renew))
  })

  it("stops the calendar after confirmation, Escape cancels, and focus lands on the create button", async () => {
    render(<TeamCalendarCard initialAddress={A1} />)
    fireEvent.click(screen.getByRole("button", { name: "Arrêter l'agenda" }))
    fireEvent.keyDown(screen.getByRole("button", { name: "Annuler" }), { key: "Escape" })
    await waitFor(() => expect(screen.getByRole("button", { name: "Arrêter l'agenda" })).toHaveFocus())

    fireEvent.click(screen.getByRole("button", { name: "Arrêter l'agenda" }))
    answer(200, { address: null })
    fireEvent.click(screen.getByRole("button", { name: "Confirmer : arrêter l'agenda" }))
    const create = await screen.findByRole("button", { name: "Créer l'adresse de l'agenda" })
    await waitFor(() => expect(create).toHaveFocus())
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/account/calendar-feed", expect.objectContaining({ body: JSON.stringify({ action: "stop" }) }))
  })

  it("says a failure in the alert region and keeps the current state", async () => {
    render(<TeamCalendarCard initialAddress={null} />)
    answer(403, { error: "L'agenda de l'organisation se crée depuis un compte de l'organisation." })
    fireEvent.click(screen.getByRole("button", { name: "Créer l'adresse de l'agenda" }))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("se crée depuis un compte"))
    expect(screen.getByRole("button", { name: "Créer l'adresse de l'agenda" })).toBeInTheDocument()
  })
})

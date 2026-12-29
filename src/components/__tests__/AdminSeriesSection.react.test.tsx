/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react"
import AdminSeriesSection from "@/components/admin/registrations/AdminSeriesSection"
import type { AdminSeriesItem, AdminSeriesOffer, AdminSeriesView } from "@/lib/registration-series-admin"

// « Séries » on the registrations page (#1921): stop a series, offer one, focus and status.
const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

const tuesday = { weekdays: [2], everyWeeks: 1, monthWeeks: [] }
const item = (id: string, person: string, removable = 2): AdminSeriesItem => ({
  id, person, pattern: tuesday, roleName: "Caisse", startTime: "17:00", endTime: "20:00", untilDay: "2031-06-24", ahead: 3, removable,
})
const offer: AdminSeriesOffer = {
  registrationId: "reg-9", person: "Karim Benali", pattern: tuesday, roleName: "Accueil", startTime: "09:00", endTime: "12:00", firstDay: "2031-03-04", ruleUntil: "2031-06-24",
}
const view = (over: Partial<AdminSeriesView> = {}): AdminSeriesView => ({
  closed: false, series: [item("s1", "Sofia Keller"), item("s2", "Lukas Meier", 0)], offers: [offer], offersCapped: false, ...over,
})
const json = (body: unknown, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 400, json: async () => body })

afterEach(() => { cleanup(); vi.unstubAllGlobals(); refresh.mockReset() })

describe("AdminSeriesSection", () => {
  it("lists each series with a stop button named by its slot, and counts the people who could follow one", () => {
    render(<AdminSeriesSection eventId="ev-1" initial={view()} />)
    expect(screen.getByRole("heading", { level: 2, name: "Séries" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /^Arrêter la série\W+Sofia Keller, chaque mardi, Caisse 17:00–20:00/ })).toHaveAttribute("aria-expanded", "false")
    const disclosure = screen.getByRole("button", { name: "Inscrire quelqu'un à toutes les dates (1 possible)" })
    expect(disclosure).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(disclosure)
    expect(disclosure).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("button", { name: /^Inscrire chaque mardi\W+Karim Benali/ })).toBeInTheDocument()
  })

  it("says when there is no series, and offers none once sign-ups are closed", () => {
    render(<AdminSeriesSection eventId="ev-1" initial={view({ series: [], closed: true })} />)
    expect(screen.getByText("Aucune série pour l'instant.")).toBeInTheDocument()
    expect(screen.getByText(/inscriptions de l'événement sont fermées/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Inscrire quelqu'un/ })).toBeNull()
  })

  it("stops a series with its dates ahead, then says so and moves focus to the next series", async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => init?.method === "POST"
      ? json({ kind: "stopped", removed: 2, kept: 0 })
      : json(view({ series: [item("s2", "Lukas Meier", 0)] })))
    vi.stubGlobal("fetch", fetchMock)
    render(<AdminSeriesSection eventId="ev-1" initial={view()} />)
    fireEvent.click(screen.getByRole("button", { name: /^Arrêter la série\W+Sofia Keller/ }))
    const panel = screen.getByRole("alertdialog", { name: "Arrêter la série de Sofia Keller ?" })
    expect(within(panel).getByRole("heading", { level: 3 })).toHaveFocus()
    fireEvent.click(within(panel).getByRole("checkbox", { name: /Retirer aussi ses 2 dates à venir/ }))
    fireEvent.click(within(panel).getByRole("button", { name: "Arrêter et retirer 2 dates" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Série arrêtée pour Sofia Keller : 2 dates retirées."))
    const post = fetchMock.mock.calls.find((c) => c[1]?.method === "POST")!
    expect(post[0]).toBe("/api/admin/events/ev-1/series/s1/stop")
    expect(JSON.parse(String(post[1]!.body))).toEqual({ removeAhead: true })
    expect(screen.getByRole("button", { name: /^Arrêter la série\W+Lukas Meier/ })).toHaveFocus()
    expect(refresh).toHaveBeenCalled()
  })

  it("offers a series in the organiser's words, on the organiser's route", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => JSON.parse(String(init?.body)).preview
      ? json({ preview: { total: 3, free: 2, waiting: 0, full: 0, mine: 1 } })
      : Promise.reject(new TypeError("Failed to fetch")))
    vi.stubGlobal("fetch", fetchMock)
    render(<AdminSeriesSection eventId="ev-1" initial={view()} />)
    fireEvent.click(screen.getByRole("button", { name: /Inscrire quelqu'un à toutes les dates/ }))
    fireEvent.click(screen.getByRole("button", { name: /^Inscrire chaque mardi\W+Karim Benali/ }))
    const panel = screen.getByRole("region", { name: "Inscrire chaque mardi : Karim Benali" })
    expect(within(panel).getByRole("heading", { level: 3 })).toHaveFocus()
    expect(within(panel).getByText("Calcul des dates…")).toBeInTheDocument()
    expect(await within(panel).findByText("3 dates : 2 avec une place libre, 1 où la personne est déjà inscrite.")).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe("/api/admin/events/ev-1/series")
    expect(within(panel).getByText(/^Jusqu'à la fin, le 24 juin 2031\./)).toBeInTheDocument()
    expect(within(panel).getByRole("button", { name: "Pas maintenant" })).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole("button", { name: "Inscrire chaque mardi" }))
    await waitFor(() => expect(within(panel).getAllByRole("alert").map((e) => e.textContent).join("")).toMatch(/connexion/i))
    fireEvent.click(within(panel).getByRole("button", { name: "Choisir une autre date de fin" }))
    const end = within(panel).getByLabelText("Dernière date")
    expect(end).toHaveAccessibleDescription("Entre le 4 mars 2031 et le 24 juin 2031.")
    fireEvent.change(end, { target: { value: "2031-12-31" } })
    expect(within(panel).getByText("Choisissez une date entre le 4 mars 2031 et le 24 juin 2031.")).toHaveAttribute("role", "alert")
    expect(within(panel).getByRole("button", { name: "Revenir à la fin des créneaux" })).toBeInTheDocument()
    // The panel is shared with the volunteer's page: none of its « tu » here.
    expect(panel.textContent).not.toMatch(/\b(tu|ton|tes|te|Réessaie|Choisis)\b/)
  })

  it("keeps the panel open and says why when the stop is refused", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ error: "Cette série est déjà arrêtée." }, false)))
    render(<AdminSeriesSection eventId="ev-1" initial={view()} />)
    fireEvent.click(screen.getByRole("button", { name: /^Arrêter la série\W+Lukas Meier/ }))
    const panel = screen.getByRole("alertdialog", { name: "Arrêter la série de Lukas Meier ?" })
    // Nothing removable: no box, the plain label.
    expect(within(panel).queryByRole("checkbox")).toBeNull()
    fireEvent.click(within(panel).getByRole("button", { name: "Arrêter la série" }))
    await waitFor(() => expect(within(panel).getByRole("alert")).toHaveTextContent("Cette série est déjà arrêtée."))
  })

  it("closes the stop panel on Escape and gives focus back to its button", () => {
    render(<AdminSeriesSection eventId="ev-1" initial={view()} />)
    const trigger = screen.getByRole("button", { name: /^Arrêter la série\W+Sofia Keller/ })
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute("aria-expanded", "true")
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" })
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(trigger).toHaveFocus()
  })
})

/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import MyRegistrationsLayout from "@/app/my/[token]/layout"
import ShiftRosterCard from "@/components/public/ShiftRosterCard"
import type { RosterViewerState, ShiftRosterEntry } from "@/lib/shift-roster"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

vi.mock("@/lib/event-kind-server", () => ({ kindOfPersonalLink: async () => "benevolat" }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// « Qui est inscrit » on the personal page (#648).
const shift = (label: string, names: string[], othersCount: number): ShiftRosterEntry => ({ shiftId: label, label, names, othersCount, own: true, date: "2031-06-06T00:00:00.000Z", startTime: "10:00", endTime: "12:00" })
const shifts = [shift("Bar", ["Aline M."], 2), shift("Accueil", [], 1), shift("Caisse", ["Zoé"], 0), shift("Scène", [], 0)]
const known = ["Bar", "Accueil", "Caisse", "Scène", "Aline\u00a0M.", "Aline M.", "Zoé", "Léa\u00a0F.", "Léa F.", "ven. 6 juin", "vendredi 6 juin", "10:00–12:00"]
const card = (state: RosterViewerState, own = shifts) => (
  <ShiftRosterCard token={"t".repeat(16)} data={{ available: true, displayName: "Léa F.", state, shifts: own }} beginChange={() => () => {}} eventPageUrl="https://club.example/fete" />
)
const show = (state: RosterViewerState, locale = "fr-x-pseudo", own = shifts) => render(card(state, own), { wrapper: textsIn(locale as AppLocale) }).container
const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })))
const hide = (c: HTMLElement) => {
  fireEvent.click(c.querySelector("#roster-visibility-anonymous")!)
  fireEvent.submit(c.querySelector("form")!)
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("« Qui est inscrit », outside the catalogue", () => {
  it.each(["visible", "visible_confirmed", "pending", "hidden", "minor"] as const)("%s: nothing, with or without a shift", (state) => {
    show(state)
    expect(textsOutsideCatalogue(known)).toEqual([])
    cleanup()
    show(state, "fr-x-pseudo", [])
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it("the choice missing: nothing", () => {
    fireEvent.submit(show("pending").querySelector("form")!)
    expect(screen.getByText("[Choisis comment les autres te voient.]")).toBeInTheDocument()
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it.each([
    [200, { available: false }, "status"], [409, { error: "En français.", code: "closed" }, "alert"], [409, { error: "En français.", code: "minor" }, "alert"], [500, {}, "alert"],
  ])("once sent (answer %i, %o): nothing", async (status, body, role) => {
    answer(status, body)
    hide(show("visible"))
    await waitFor(() => expect(screen.getByRole(role)).toHaveTextContent(/^\[/))
    expect(textsOutsideCatalogue(known)).toEqual([])
  })
})

describe("« Qui est inscrit » in another language", () => {
  const french = (c: HTMLElement) => [...c.querySelectorAll('[lang="fr"]')].map((e) => e.textContent)

  it("marks the shifts, never the server's sentence", async () => {
    answer(429, { error: "Trop de tentatives." })
    const c = show("visible", "el")
    expect(french(c)).toEqual(["Bar", "Accueil", "Caisse", "Scène"])
    hide(c)
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Trop de tentatives."))
    expect(french(c)).toEqual(["Bar", "Accueil", "Caisse", "Scène"])
    answer(500, {})
    fireEvent.submit(c.querySelector("form")!)
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Ton choix n'a pas pu être enregistré."))
    expect(french(c)).toEqual(["Bar", "Accueil", "Caisse", "Scène"])
  })
})

it("the personal page's layout gives the card its texts", async () => {
  const { container } = render(await MyRegistrationsLayout({ params: Promise.resolve({ token: "t".repeat(16) }), children: card("visible") }))
  expect(screen.getByRole("heading", { name: "Qui est inscrit" })).toBeInTheDocument()
  expect(container).toHaveTextContent("et 2 autres bénévoles")
  expect(container.innerHTML).not.toMatch(/shiftRoster\.|signupFields\./)
})

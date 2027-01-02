/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

const link = "t".repeat(16)
vi.mock("@/lib/event-kind-server", () => ({ kindOfPersonalLink: async () => "benevolat" }))
vi.mock("next/navigation", () => ({ useParams: () => ({ token: "t".repeat(16) }) }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

import MyRegistrationsLayout, { generateMetadata } from "@/app/my/[token]/layout"
import MyRegistrationPage from "@/app/my/[token]/page"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

// The sentences of « Mes inscriptions » itself (#648): its cards have their own tests.
const shift = (over = {}) => ({ label: "Bar", date: "2031-07-05T00:00:00.000Z", startTime: "18:00", endTime: "22:00", ...over })
const reg = (id: string, status: string, over = {}) => ({ id, editToken: id === "r1" ? link : id.repeat(8), status, shift: shift(), ...over })
const page = (registrations: unknown[], over = {}) => ({
  event: { id: "e1", title: "Fête", slug: "fete" }, volunteer: { firstName: "Chloé", lastName: "Roy", email: "chloe@example.org" },
  registrations, orgHomeUrl: "https://o.example", eventUrl: "https://o.example/f", eventPageUrl: "https://o.example/f", signUpUrl: "https://o.example/f",
  timeZone: "Europe/Zurich", organizationName: "Les Amis", contactEmail: "contact@example.org", confirmationHtml: "<p>Bienvenue</p>", ...over,
})
const every = [
  reg("r1", "active", { outsideVolunteering: true }),
  reg("r2", "active", { selfCancel: { allowed: false, reason: "deadline" }, shift: shift({ sectorLeaderNames: ["Paul"], contactName: "Léa", contactPhone: "079 000 00 00" }) }),
  reg("r3", "waiting", { waitingPosition: 3 }), reg("r4", "waiting"), reg("r5", "offered", { waitingExpiresAt: "2031-07-04T08:30:00Z" }), reg("r6", "requested"),
]
/** What the association and the person wrote, and the dates: French whatever the page's language. */
const known = ["Fête", "Bienvenue", "Chloé", "Roy", "benevol.app v", "chloe@example.org", "contact@example.org", "Les Amis", "Paul", "Léa", "Bar", "samedi 5 juillet", "vendredi 4 juillet", "2031", "18h–22h", "18h", "22h"]
const serve = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async (url: string) =>
  /\/registrations\/[^/]+$/.test(url) ? new Response(JSON.stringify(body), { status }) : new Response("{}")))
const show = (locale = "fr-x-pseudo") => render(<MyRegistrationPage />, { wrapper: textsIn(locale as AppLocale) }).container

beforeEach(() => { document.title = "" })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("« Mes inscriptions », outside the catalogue", () => {
  it.each([["with a link to sign up", {}], ["sign-ups closed", { signUpUrl: null }], ["event no longer published, no name", { signUpUrl: null, eventPageUrl: null, organizationName: null }]])("every state of a place, %s: nothing", async (_name, over) => {
    serve(200, page(every, over))
    show()
    expect(textsOutsideCatalogue([])).toEqual([])
    await screen.findByRole("heading", { level: 1, name: "[Mes inscriptions]" })
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it("after the last withdrawal: nothing", async () => {
    serve(200, page([]))
    show()
    await screen.findByRole("heading", { level: 1, name: "[Toutes tes inscriptions ont été annulées]" })
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it("an organisation that is not available any more: nothing", async () => {
    serve(403, { error: "x", code: "org_unavailable", contactEmail: "contact@example.org" })
    show()
    await waitFor(() => expect(screen.queryByRole("heading", { level: 1 })).toBeInTheDocument())
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it("no answer from the server: the page's own sentence, not the server's", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline") }))
    show()
    expect(await screen.findByText("[Une erreur est survenue. Réessaie.]")).not.toHaveAttribute("lang")
    expect(textsOutsideCatalogue(known)).toEqual([])
  })
})

describe("« Mes inscriptions » in another language", () => {
  it("marks what the association wrote and the dates, not the page's sentences", async () => {
    serve(200, page([reg("r1", "waiting", { waitingPosition: 3 })]))
    show("el")
    await screen.findByRole("heading", { level: 1 })
    for (const text of ["Fête", "Bar", "Bienvenue"]) expect(screen.getAllByText(text)[0].closest("[lang]")).toHaveAttribute("lang", "fr")
    expect(screen.getByRole("heading", { level: 1 }).closest("[lang]")).toBeNull()
  })
})

describe("the layout", () => {
  it("gives the page its texts, and the tab and Home Screen their name", async () => {
    serve(200, page(every))
    const errors = vi.spyOn(console, "error")
    const { container } = render(await MyRegistrationsLayout({ params: Promise.resolve({ token: "t".repeat(16) }), children: <MyRegistrationPage /> }))
    await screen.findByRole("heading", { level: 1, name: "Mes inscriptions" })
    expect(screen.getByText("Liste d'attente · position 3")).toBeInTheDocument()
    expect(screen.getByText("Confirme avant vendredi 4 juillet à 10:30, sinon la place passe à la personne suivante.")).toBeInTheDocument()
    expect(screen.getByText("Contacter Les Amis", { exact: false, selector: "li" })).toHaveTextContent("Contacter Les Amis : contact@example.org")
    fireEvent.click(screen.getByRole("button", { name: /^Annuler le créneau/ }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    // A text the layout does not give shows as its key.
    expect(container.textContent).not.toMatch(/myPage\.|registrationState\.|waitlistSteps\./)
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
    expect(await generateMetadata()).toEqual({ title: "Mes inscriptions", robots: { index: false }, manifest: "/my/manifest.webmanifest", appleWebApp: { title: "Mes inscriptions" } })
  })
})

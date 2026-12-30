/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import MyRegistrationsLayout from "@/app/my/[token]/layout"
import TeamNotesCard from "@/components/public/TeamNotesCard"
import { TEAM_NOTE_ERRORS, TEAM_NOTE_MAX, type TeamNotesData } from "@/lib/team-notes"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn, textsOf } from "../testing"

vi.mock("@/lib/event-kind-server", () => ({ kindOfPersonalLink: async () => "benevolat" }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// « Les mots de l'équipe » on the personal page (#648).
const WHEN = "mardi 5 janvier à 14h05"
const known = ["Bar", "Accueil", "Léa", "Marc", "Plus de lait", "Du pain", WHEN]
const note = { id: "1", text: "Plus de lait", author: "Léa", createdAt: "2027-01-05T13:05:00Z", mine: true }
const page = (signedAs: string | null, postes = 2): TeamNotesData => ({
  available: true, signedAs,
  roles: [{ roleName: "Bar", writeShiftId: "s1", notes: [note, { ...note, id: "2", mine: false, author: null }] }, { roleName: "Accueil", writeShiftId: null, notes: [] }].slice(0, postes),
})
const card = <TeamNotesCard token={"t".repeat(16)} timeZone="Europe/Zurich" />
const answers = (first: TeamNotesData, status = 200, body: unknown = first) =>
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method ? body : first), { status: init?.method ? status : 200 })))
const show = (locale: string) => render(card, { wrapper: textsIn(locale as AppLocale) })
async function send(text = "Du pain") {
  const field = await screen.findByRole("textbox")
  fireEvent.change(field, { target: { value: text } })
  fireEvent.submit(field.closest("form")!)
  return field
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("« Les mots de l'équipe », outside the catalogue", () => {
  it.each([["Marc", 2], [null, 1]] as const)("nothing, signed %s, %i poste(s), the deletion asked", async (signedAs, postes) => {
    answers(page(signedAs, postes))
    show("fr-x-pseudo")
    fireEvent.click(await screen.findByRole("button", { expanded: false }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it.each([[201, page("Marc")], [409, { error: "En français.", code: "closed" }], [500, {}]])("nothing once sent (answer %i)", async (status, body) => {
    answers(page("Marc"), status, body)
    show("fr-x-pseudo")
    const field = await send()
    if (status === 201) await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("[Ton mot est enregistré.]"))
    else await waitFor(() => expect(field).toBeInvalid())
    expect(textsOutsideCatalogue(known)).toEqual([])
  })
})

describe("« Les mots de l'équipe » in another language", () => {
  const french = (c: HTMLElement) => [...c.querySelectorAll('[lang="fr"]')].map((e) => e.textContent)

  it("marks the postes, and the server's sentence only when the card has none of its own", async () => {
    answers(page("Marc"), 429, { error: "Trop de tentatives." })
    const { container } = show("de")
    const field = await send()
    await waitFor(() => expect(field).toBeInvalid())
    expect(french(container)).toEqual(["Bar", "Trop de tentatives.", "Accueil"])
    cleanup()
    answers(page("Marc"), 409, { error: "Le serveur.", code: "closed" })
    const again = show("de").container
    const other = await send()
    await waitFor(() => expect(other).toBeInvalid())
    expect(french(again)).toEqual(["Bar", "Accueil"])
  })
})

it("the card and the server refuse a note with the same words", () => {
  const t = textsOf("teamNotes")
  for (const code of ["empty", "too_long"] as const) expect(t(`error.${code}`, { max: String(TEAM_NOTE_MAX) })).toBe(TEAM_NOTE_ERRORS[code])
})

it("the personal page's layout gives the card its texts", async () => {
  answers(page("Marc"))
  render(await MyRegistrationsLayout({ params: Promise.resolve({ token: "t".repeat(16) }), children: card }))
  expect(await screen.findByRole("heading", { name: "Les mots de l'équipe" })).toBeInTheDocument()
})

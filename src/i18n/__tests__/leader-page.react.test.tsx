/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import SectorLeaderLayout from "@/app/leader/[token]/layout"
import SectorLeaderPage from "@/app/leader/[token]/page"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

vi.mock("next/navigation", () => ({ useParams: () => ({ token: "t".repeat(16) }) }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// The page of a poste's or a sector's leader (#648), in the pseudo-language.
const shift = { roleName: "Bar", label: "Soir", date: "2031-07-04T00:00:00.000Z", startTime: "18:00", endTime: "20:00" }
const person = (id: string, status: string) => ({ id, status, comment: "Zut", volunteer: { firstName: "Alix", lastName: id, email: "a@x.ch", phone: "079 111 11 11", phones: [{ phone: "079 111 11 11", note: "Mère" }] }, shift })
const data = (kind: "poste" | "sector", people = [person("Roy", "active"), person("Favre", "waiting")]) => ({
  event: { title: "Fête", slug: "fete" }, roleName: "Bar", leaderName: "Sam", scope: { kind, name: "Bar" }, heading: "Zed", postes: ["Bar", "Tri"],
  readBefore: [{ title: "Tenir la caisse", url: "https://asso.example/caisse" }], registrations: people,
  staffing: [{ ...shift, capacity: 4, minVolunteers: 2, active: 1, state: "below_minimum" }, { ...shift, date: "2031-07-05T00:00:00.000Z", capacity: 4, minVolunteers: 2, active: 2, state: "minimum_reached" }],
})
const kindOfLeaderLink = vi.hoisted(() => vi.fn(async () => "benevolat"))
vi.mock("@/lib/event-kind-server", () => ({ kindOfLeaderLink }))
const known = ["Fête", "Zed", "Bar", "Tri", "Soir", "Alix", "Roy", "Favre", "Zut", "Mère", "a@x.ch", "079 111 11 11", "Tenir la caisse", "vendredi 4 juillet", "samedi 5 juillet", "18h–20h", "benevol.app v"]
const answers = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })))
const open = () => render(<SectorLeaderPage />, { wrapper: textsIn("fr-x-pseudo" as AppLocale) })

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("the leader's page", () => {
  it.each(["poste", "sector"] as const)("has no text outside the catalogue (%s)", async (kind) => {
    answers(200, data(kind))
    open()
    expect(textsOutsideCatalogue(known)).toEqual([])
    await screen.findByRole("heading", { level: 1, name: "Zed" })
    expect(textsOutsideCatalogue(known)).toEqual([])
    const day = screen.queryByRole("combobox")
    if (day) fireEvent.change(day, { target: { value: "2031-07-05" } })
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it.each([404, 429, 500])("nor when the link fails (%i)", async (status) => {
    answers(status, {})
    open()
    await screen.findByRole("heading", { level: 1 })
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it("gets its texts from its layout", async () => {
    answers(200, data("poste", []))
    render(await SectorLeaderLayout({ children: <SectorLeaderPage />, params: Promise.resolve({ token: "t".repeat(16) }) }))
    expect(await screen.findByText("Personne n'est encore inscrit·e sur ce poste.")).toBeInTheDocument()
    expect(screen.getByText("Sous ce nombre de personnes, le créneau ne peut pas tourner.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Guide bénévole" })).toBeInTheDocument()
  })

  it("speaks of activities for the leader of an activity", async () => {
    kindOfLeaderLink.mockResolvedValueOnce("activite")
    answers(200, data("poste", []))
    render(await SectorLeaderLayout({ children: <SectorLeaderPage />, params: Promise.resolve({ token: "t".repeat(16) }) }))
    expect(await screen.findByText("Personne n'est encore inscrit·e sur cette activité.")).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/poste(?!r)|mission/)
  })
})

/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import MyRegistrationsLayout from "@/app/my/[token]/layout"
import AvailabilityForm from "@/components/AvailabilityForm"
import PersonalLinkPanel from "@/components/PersonalLinkPanel"
import AllRegistrationsLinkCard from "@/components/public/AllRegistrationsLinkCard"
import { TeamNameProvider } from "@/components/public/TeamNameContext"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// The personal links and « Mes disponibilités » on the personal page (#648).
const link = "t".repeat(16)
const panel = (linkEmailedAt: string | null) => <TeamNameProvider value="Les Amis"><PersonalLinkPanel token={link} linkEmailedAt={linkEmailedAt} timeZone="Europe/Zurich" contactEmail="contact@example.org" eventTitle="Fête" /></TeamNameProvider>
const all = <TeamNameProvider value="Les Amis"><AllRegistrationsLinkCard token={link} /></TeamNameProvider>
const availability = <AvailabilityForm token={link} initialPeriods={["morning"]} initialNote="sauf mardi" />
const known = ["Les Amis", "samedi 4 juillet à 10:30", "sauf mardi"]
const show = (ui: React.ReactElement, locale = "fr-x-pseudo") => render(ui, { wrapper: textsIn(locale as AppLocale) }).container
const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })))

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("the personal links, outside the catalogue", () => {
  it.each([["never emailed", panel(null)], ["emailed", panel("2026-07-04T08:30:00Z")], ["all registrations", all]])("%s: nothing, before and after the request", async (_name, ui) => {
    for (const status of [200, 500]) {
      answer(status, {})
      const c = show(ui)
      fireEvent.click(c.querySelector("button")!)
      expect(textsOutsideCatalogue(known)).toEqual([])
      await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/^\[/))
      expect(textsOutsideCatalogue(known)).toEqual([])
      cleanup()
    }
  })
})

describe("« Mes disponibilités », outside the catalogue", () => {
  it("nothing: at rest, unchanged, saved, cleared, refused", async () => {
    answer(200, {})
    const c = show(availability)
    const form = c.querySelector("form")!
    const clean = () => expect(textsOutsideCatalogue([...known, "[Matin]", "[Soir]"])).toEqual([])
    clean()
    fireEvent.submit(form)
    expect(screen.getByRole("status")).toHaveTextContent("[Aucune modification à enregistrer.]")
    fireEvent.click(screen.getByRole("checkbox", { name: "[Soir]" }))
    fireEvent.submit(form)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("[Disponibilités enregistrées : [Matin], [Soir] · sauf mardi.]"))
    clean()
    answer(500, {})
    fireEvent.click(screen.getByRole("checkbox", { name: "[Soir]" }))
    fireEvent.submit(form)
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("[Enregistrement impossible. Réessaie plus tard.]"))
    clean()
  })
})

describe("in another language", () => {
  it.each([["personal link", panel(null)], ["all registrations", all]])("%s: marks the server's sentence, not the card's own", async (_name, ui) => {
    answer(200, { message: "Demande enregistrée : tu vas recevoir ce lien." })
    const c = show(ui, "de")
    fireEvent.click(c.querySelector("button")!)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("tu vas recevoir"))
    expect(screen.getByRole("status")).toHaveAttribute("lang", "fr")
    answer(500, {})
    fireEvent.click(c.querySelector("button")!)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Réessaie plus tard."))
    expect(screen.getByRole("status")).not.toHaveAttribute("lang")
  })

  it("« Mes disponibilités »: marks the server's refusal", async () => {
    answer(429, { error: "Trop de tentatives." })
    const c = show(availability, "de")
    fireEvent.click(screen.getByRole("checkbox", { name: "Soir" }))
    fireEvent.submit(c.querySelector("form")!)
    expect(await screen.findByRole("alert")).toHaveAttribute("lang", "fr")
  })
})

it("the personal page's layout gives them their texts", async () => {
  const { container } = render(await MyRegistrationsLayout({ children: <>{panel(null)}{all}{availability}</> }))
  for (const name of ["Ton lien personnel", "Retrouver toutes mes inscriptions", "Mes disponibilités"]) expect(screen.getByRole("heading", { name })).toBeInTheDocument()
  expect(container.innerHTML).not.toMatch(/myPage\./)
})

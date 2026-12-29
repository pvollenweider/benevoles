/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"

let search = ""
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  useParams: () => ({ eventSlug: "fete" }),
}))

import SuccessPageClient from "@/app/[eventSlug]/success/SuccessPageClient"
import type { SignupAbsence } from "@/lib/volunteer-absence-copy"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

// The page after a sign-up (#648): every state in the pseudo-language, and its French sentences.

const HTML = "<p>Écrit par eux</p>"
const AWAY = { fromDay: "2031-03-10", untilDay: "2031-03-20" }
const ABSENCE: SignupAbsence = { held: [{ ...AWAY, days: ["2031-03-11"] }], waiting: [{ ...AWAY, days: ["2031-03-18"] }], organizationName: null }
type Details = { confirmationHtml?: string | null; absence?: SignupAbsence | null }

/** The address of a sign-up whose personal link is known. */
const own = (rest = "") => `token=example${rest && `&${rest}`}`

/** Every state, as [name, address, details behind the link]. */
const states: [string, string, Details?][] = [
  ["without a link", ""],
  ["without a link, a series to confirm", "series=link"],
  ["email to confirm, places", "confirm=1&held=2&expires=2030-11-12T17:00:00.000Z&tz=Europe/Zurich&series=pending"],
  ["email to confirm, places and waiting list", "confirm=1&held=1&waiting=1&expires=2030-11-12T17:00:00.000Z"],
  ["email to confirm, waiting list only", "confirm=1&waiting=2&expires=2030-11-12T17:00:00.000Z"],
  ["email to confirm, no readable deadline", "confirm=1&held=1&expires=demain"],
  ["confirmed", own()],
  ["confirmed, the association's message", own(), { confirmationHtml: HTML }],
  ["confirmed, dates during an absence", own(), { absence: ABSENCE }],
  ["confirmed, email to confirm", own("confirm=1&held=1")],
  ["one request", own("requested=1&active=0")],
  ["requests", own("requested=3&active=0")],
  ["a request beside a place", own("requested=1&active=1")],
  ["requests beside a waiting list", own("requested=2&active=0&waitlisted=1")],
  ["a place and a waiting list", own("waitlisted=1")],
  ["a place and waiting lists", own("waitlisted=2")],
  ["waiting list", own("waitlist=1")],
  ["one thing updated", own("updated=phone")],
  ["two things updated", own("updated=phone&updatedAnswers=1")],
  ["everything updated", own("updated=phone,lastName,firstName&updatedAnswers=2")],
  ["a series without more dates", own("series=0")],
  ["a series with a date", own("series=1")],
  ["a series with dates", own("series=8")],
  ["embedded", own("embed=1&org=club")],
  ["embedded, without a link", "embed=1"],
]

async function show(address: string, details: Details = {}, locale: "fr" | "fr-x-pseudo" = "fr") {
  search = address
  vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(
    url.includes("/push") ? { publicKey: null } : { volunteer: {}, registrations: [], confirmationHtml: null, ...details },
  ))))
  const { container } = render(<SuccessPageClient />, { wrapper: textsIn(locale) })
  await act(async () => { await new Promise((r) => setTimeout(r)) })
  return container
}
const textOf = async (address: string) => {
  cleanup()
  return (await show(address)).textContent!.replace(/\s+/g, " ")
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("the page after a sign-up, outside the catalogue", () => {
  it.each(states)("%s: nothing", async (_name, address, details) => {
    await show(address, details, "fr-x-pseudo")
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^\[.+\]$/)
    expect(textsOutsideCatalogue(["Écrit par eux", "lundi 10 mars 2031", "mardi 11 mars 2031", "mardi 18 mars 2031", "jeudi 20 mars 2031", "mardi 12 novembre", "benevol.app v", "benevol.app", "Bénévoles"])).toEqual([])
  })
})

describe("the page after a sign-up, in French", () => {
  it("says what waits for an answer, and never calls it a place", async () => {
    expect(await textOf(own("requested=1&active=0"))).toContain("Demande envoyéeCe créneau est sur validation : ce n'est pas encore une inscription confirmée.")
    expect(await textOf(own("requested=3&active=0"))).toContain("Demandes envoyées3 créneaux sont sur validation :")
    expect(await textOf(own("requested=1&active=1"))).toContain("Un de tes créneaux est sur validation :")
    expect(await textOf(own("requested=2&active=1"))).toContain("Inscription confirmée !2 de tes créneaux sont sur validation :")
  })
  it("says which part is only a waiting list", async () => {
    expect(await textOf(own("waitlisted=1"))).toContain("Un de tes créneaux est complet : pour ce créneau, tu es sur la liste d'attente, ce n'est pas encore une place confirmée. Si une place se libère, tu recevras un email et tu auras 24 heures pour la prendre.")
    expect(await textOf(own("waitlisted=3"))).toContain("3 de tes créneaux sont complets : pour ces créneaux, tu es sur la liste d'attente, ce ne sont pas encore des places confirmées. Si une place")
    expect(await textOf(own("waitlist=1&waitlisted=2"))).not.toContain("tes créneaux")
  })
  it("says until when the places are held, in the organisation's time zone", async () => {
    const held = await textOf("confirm=1&held=1&expires=2030-11-12T17:00:00.000Z")
    expect(held).toContain("clique sur « Confirmer mon inscription »")
    expect(held).toContain("Tes places sont réservées jusqu'au mardi 12 novembre à 18:00. Passé ce délai")
    const waiting = await textOf("confirm=1&waiting=1&expires=2030-11-12T17:00:00.000Z")
    expect(waiting).toContain("Aucune place n'est réservée pour l'instant")
    expect(waiting).not.toContain("Tes places sont réservées")
  })
  it("lists what was updated", async () => {
    expect(await textOf(own("updated=phone"))).toContain("Modifications enregistrées : ton téléphone.")
    expect(await textOf(own("updated=phone&updatedAnswers=1"))).toContain("Modifications enregistrées : ton téléphone et 1 réponse.")
    expect(await textOf(own("updated=phone,lastName,firstName&updatedAnswers=2"))).toContain("Modifications enregistrées : ton prénom, ton nom, ton téléphone et 2 réponses.")
    expect(await textOf(own())).not.toContain("Modifications enregistrées")
  })
  it.each([
    ["0", "Série en place : les prochaines dates seront ajoutées quand elles ouvrent."],
    ["1", "Série en place : 1 autre date ajoutée, à retrouver sur ta page."],
    ["8", "Série en place : 8 autres dates ajoutées, à retrouver sur ta page."],
    ["pending", "Une fois ton inscription confirmée par email"],
    ["link", "tu vas recevoir un second email"],
  ])("tells what became of the series (%s)", async (series, text) => {
    expect(await textOf(own(`series=${series}`))).toContain(text)
  })
})

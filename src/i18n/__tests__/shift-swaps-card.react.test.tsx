/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import MyRegistrationsLayout from "@/app/my/[token]/layout"
import ShiftSwapsCard from "@/components/public/ShiftSwapsCard"
import type { MySwap, VolunteerSwapView } from "@/lib/shift-swap-view"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

vi.mock("@/lib/event-kind-server", () => ({ kindOfPersonalLink: async () => "benevolat" }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// « Échanger un créneau » on the personal page (#648).
const shift = (roleName: string, label: string, date: string, locationDetails: string | null = null) => ({ id: roleName, roleName, label, date, startTime: "10:00", endTime: "12:00", locationDetails, instructions: null })
const bar = shift("Bar", "Soir", "2030-07-04"), till = shift("Caisse", "Caisse", "2030-07-05", "Tente nord")
const deadline = "2030-07-04T08:00:00.000Z"
const REASON = "Cet échange crée un conflit d'horaire."
const swap = (status: MySwap["status"], over: Partial<MySwap> = {}): MySwap => ({ requestId: `q-${status}`, side: "requester", status, revision: 1, deadline, needsApproval: false, gives: bar, receives: till, endMessage: null, otherName: "Jean D.", ...over })
const others = {
  publishable: [{ registrationId: "r1", deadline, shift: bar }],
  offers: [{ requestId: "o1", shift: till, deadline, registrationIds: ["r1", "r2"] }, { requestId: "o2", shift: till, deadline, registrationIds: ["gone"] }],
  ownShifts: { r1: bar, r2: till },
}
const view = (mine: MySwap[], over: Partial<VolunteerSwapView> = {}): VolunteerSwapView => ({ enabled: true, scope: "poste", publishable: [], offers: [], ownShifts: {}, mine, ...over })
// What stays in French: the association's words, the names, the days and hours, the server's reasons.
const known = ["Bar", "Soir", "Caisse", "Tente nord", "Jean D.", "Jean\u00a0D.", "Bar, Soir", "jeudi 4 juillet", "vendredi 5 juillet", "de 10h à 12h", "à 10:00", REASON]

function serve(v: VolunteerSwapView, status = 200, body: unknown = {}) {
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === "POST" ? new Response(JSON.stringify(body), { status }) : new Response(JSON.stringify(v))))
}
const card = <ShiftSwapsCard token={"t".repeat(16)} timeZone="Europe/Zurich" onShiftsChanged={() => {}} />
async function show(v: VolunteerSwapView, locale = "fr-x-pseudo") {
  const { container } = render(card, { wrapper: textsIn(locale as AppLocale) })
  await waitFor(() => expect(container.querySelector("[data-swaps-card]")).toBeInTheDocument())
  expect(container.querySelectorAll("li").length).toBeGreaterThanOrEqual(v.mine.length)
  return container
}
const press = (c: HTMLElement, start: string) => fireEvent.click([...c.querySelectorAll("button")].find((b) => b.textContent!.startsWith(start))!)

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("« Échanger un créneau », outside the catalogue", () => {
  it.each(["open", "offered", "approval", "applied", "withdrawn", "refused", "expired", "impossible", "cancelled"] as const)("a request « %s », from both sides, with or without a reason: nothing", async (status) => {
    for (const side of ["requester", "counterpart"] as const) for (const endMessage of [null, REASON]) for (const otherName of ["Jean D.", null]) {
      const v = view([swap(status, { side, endMessage: ["refused", "withdrawn", "impossible"].includes(status) ? endMessage : null, otherName })])
      serve(v)
      await show(v)
      expect(textsOutsideCatalogue([...known, "cet échange crée un conflit d'horaire"])).toEqual([])
      cleanup()
    }
  })

  it.each(["poste", "secteur"] as const)("what can be published and offered (%s), and a choice missing: nothing", async (scope) => {
    const v = view([], { ...others, scope })
    serve(v)
    const c = await show(v)
    fireEvent.click(c.querySelector("#swap-offer-o1")!)
    expect(await screen.findByText("[Choisis le créneau que tu cèdes.]")).toBeInTheDocument()
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it.each([
    [200, { status: "applied" }, "[role=status]"], [200, { status: "approval" }, "[role=status]"], [409, { code: "revision", error: "En français." }, "#swap-q-offered-error"], [500, {}, "#swap-q-offered-error"],
  ])("the question, then the answer (%i, %o): nothing", async (status, body, place) => {
    const v = view([swap("offered", { needsApproval: true })])
    serve(v, status, body)
    const c = await show(v)
    press(c, "[Accepter")
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    expect(textsOutsideCatalogue([...known, "l'équipe"])).toEqual([])
    press(c, "[Oui")
    await waitFor(() => expect(c.querySelector(place)).toHaveTextContent(/^\[(?!Envoi)/))
    expect(textsOutsideCatalogue(known)).toEqual([])
  })
})

describe("« Échanger un créneau » in another language", () => {
  const french = (c: HTMLElement) => [...c.querySelectorAll('[lang="fr"]')].map((e) => e.textContent)

  it("marks the shifts and the server's reason, not the sentence around them", async () => {
    const v = view([swap("impossible", { endMessage: REASON })])
    serve(v)
    expect(french(await show(v, "de"))).toEqual(["Bar, Soir, jeudi 4 juillet, de 10h à 12h", "cet échange crée un conflit d'horaire"])
  })

  it("says its own sentence for a reason it knows, after an end or a refusal", async () => {
    const v = view([swap("impossible", { endMessage: "Autre.", endReason: "overlap" })], others)
    for (const [body, said] of [
      [{ code: "deadline", error: "Autre." }, "Le délai pour cet échange est passé."],
      [{ code: "not_possible", reply: "swapOfferNotPossible", error: "Autre." }, "Cet échange n'est pas possible avec ce créneau. Propose un autre de tes créneaux."],
      [{ reply: "swapExpired", error: "Autre." }, "Cette demande d'échange a expiré."],
    ] as const) {
      serve(v, 409, body)
      const c = await show(v, "de")
      expect(c).toHaveTextContent("L'échange ne peut plus être effectué : cet échange crée un conflit d'horaire. Tu conserves ton créneau.")
      expect(french(c)).not.toContain("cet échange crée un conflit d'horaire")
      press(c, "Je cherche")
      await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(said))
      expect(screen.getByRole("alert")).not.toHaveAttribute("lang")
      cleanup()
    }
  })

  it("marks the server's sentence only when the card has none of its own", async () => {
    const v = view([], others)
    serve(v, 409, { code: "busy", error: "Ce créneau est déjà pris." })
    const c = await show(v, "de")
    press(c, "Je cherche")
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Ce créneau est déjà pris."))
    expect(screen.getByRole("alert")).toHaveAttribute("lang", "fr")
    serve(v, 500, {})
    press(c, "Je cherche")
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("L'échange n'a pas pu être enregistré. Réessaie."))
    expect(screen.getByRole("alert")).not.toHaveAttribute("lang")
  })
})

it("the personal page's layout gives the card its texts", async () => {
  const v = view([swap("offered")], others)
  serve(v)
  const { container } = render(await MyRegistrationsLayout({ params: Promise.resolve({ token: "t".repeat(16) }), children: card }))
  expect(await screen.findByRole("heading", { name: "Échanger un créneau" })).toBeInTheDocument()
  expect(screen.getByRole("heading", { name: /^Jean, initiale D te propose un échange\s: Bar, Soir/ })).toBeInTheDocument()
  expect(container.innerHTML).not.toMatch(/shiftSwaps\.|shiftRoster\./)
})

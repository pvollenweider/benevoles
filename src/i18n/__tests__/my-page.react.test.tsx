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
import MyShiftTaskLists from "@/components/public/MyShiftTaskLists"
import MyWorkloadLimits from "@/components/public/MyWorkloadLimits"
import { TeamNameProvider } from "@/components/public/TeamNameContext"
import type { AppLocale } from "../locales"
import { accepted, refused } from "@/lib/route-replies"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn, textsOf } from "../testing"

vi.mock("@/lib/event-kind-server", () => ({ kindOfPersonalLink: async () => "benevolat" }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// The personal links, « Mes disponibilités », « Mes limites » and the tasks on the personal page (#648).
const PSEUDO = "fr-x-pseudo" as AppLocale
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
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("[Aucune modification à enregistrer.]"))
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

const limits = <TeamNameProvider value="Les Amis"><MyWorkloadLimits token={link} /></TeamNameProvider>
const tasks = <MyShiftTaskLists url="/api/tasks" timeZone="Europe/Zurich" />
const event = { maxContinuousMinutes: 360, minBreakMinutes: 30, maxDailyMinutes: 600, maxEventMinutes: 2400, minRestMinutes: 600 }
const myLimits = { available: true, event, mine: { minRestMinutes: 720 }, organisation: { maxDailyMinutes: 480, minBreakMinutes: 45 } }
const shift = (shiftId: string, state: string) => ({ shiftId, roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "18:00", endTime: "22:00", state, opensAt: "2026-07-04T15:30:00.000Z", earlier: false, tasks: [{ id: "a", label: "Ouvrir la caisse", done: false }] })
const myTasks = { shifts: [shift("s1", "open"), shift("s2", "before")] }
/** Reads answer `read`, changes answer `status` and `body`. */
const serve = (read: unknown, status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) =>
  init?.method ? new Response(JSON.stringify(body), { status }) : new Response(JSON.stringify(read))))

describe("« Mes limites » and the tasks, outside the catalogue", () => {
  it.each([[200, myLimits, "status"], [500, {}, "alert"]])("« Mes limites » (answer %i, %o): nothing", async (status, body, role) => {
    serve(myLimits, status, body)
    const c = show(limits)
    await waitFor(() => expect(c.querySelector("form")).toBeInTheDocument())
    expect(textsOutsideCatalogue([...known, "8 h", "45 min"])).toEqual([])
    fireEvent.submit(c.querySelector("form")!)
    await waitFor(() => expect(screen.getByRole(role)).toHaveTextContent(/^\[/))
    expect(textsOutsideCatalogue([...known, "8 h", "45 min"])).toEqual([])
  })

  it("« Mes limites » turned off meanwhile: nothing", async () => {
    serve(myLimits, 200, { available: false })
    const c = show(limits)
    await waitFor(() => expect(c.querySelector("form")).toBeInTheDocument())
    fireEvent.submit(c.querySelector("form")!)
    await waitFor(() => expect(c.querySelector("form")).toBeNull())
    expect(c).not.toBeEmptyDOMElement()
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it.each([200, 500])("the tasks (answer %i): nothing but what the association wrote", async (status) => {
    serve(myTasks, status, {})
    show(tasks)
    fireEvent.click(await screen.findByRole("checkbox"))
    await waitFor(() => expect(screen.getAllByRole(status === 200 ? "status" : "alert").map((e) => e.textContent).join("")).toMatch(/^\[/))
    expect(textsOutsideCatalogue(["Ouvrir la caisse", "Bar", "samedi 4 juillet", "à 17h30", "18:00 à 22:00"])).toEqual([])
  })
})

describe("in another language", () => {
  it("the tasks: marks what the association wrote, not the server's refusal", async () => {
    serve(myTasks, 409, { error: "Cette tâche a été retirée de la liste.", code: "no_task" })
    const c = show(tasks, "de")
    fireEvent.click(await screen.findByRole("checkbox"))
    const alert = () => [...c.querySelectorAll('[role="alert"]')].find((e) => e.textContent)
    await waitFor(() => expect(alert()).toHaveTextContent("Cette tâche a été retirée de la liste."))
    expect(alert()).not.toHaveAttribute("lang")
    expect(screen.getAllByRole("heading", { level: 3 })[0]).toHaveAttribute("lang", "fr")
    expect(screen.getByRole("heading", { level: 2 }).closest("[lang]")?.getAttribute("lang")).not.toBe("fr")
  })

  it("the tasks: a refusal the page knows is its own sentence, not marked French", async () => {
    serve(myTasks, 409, refused("taskRetired", { code: "no_task" }))
    const c = show(tasks, "de")
    fireEvent.click(await screen.findByRole("checkbox"))
    const alert = () => [...c.querySelectorAll('[role="alert"]')].find((e) => e.textContent)
    await waitFor(() => expect(alert()).toHaveTextContent("Cette tâche a été retirée de la liste."))
    expect(alert()).not.toHaveAttribute("lang")
  })

  it("« Mes limites »: says a known problem itself, without marking it", async () => {
    serve(myLimits, 400, { error: "À corriger.", problems: [{ field: "personalMaxDailyMinutes", message: "Trop long.", reason: { code: "looser", limit: "maxDailyMinutes", event: 480 } }] })
    const c = show(limits, "de")
    fireEvent.click(await screen.findByRole("button", { name: "Enregistrer mes limites" }))
    // In the alert, and under its field.
    await waitFor(() => expect(screen.getAllByText(/jamais moins stricte que la limite de l'événement \(8 h\)/)).toHaveLength(2))
    expect(c.querySelector('form [lang], [role="alert"] [lang]')).toBeNull()
  })

  it("« Mes limites »: says the server's refusal and its problems, already in the page's language", async () => {
    serve(myLimits, 400, { error: "À corriger.", problems: [{ field: "personalMaxDailyMinutes", message: "Trop long." }] })
    const c = show(limits, "de")
    await waitFor(() => expect(c.querySelector("form")).toBeInTheDocument())
    fireEvent.submit(c.querySelector("form")!)
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("À corriger."))
    expect(screen.getByText("À corriger.")).not.toHaveAttribute("lang")
    expect(screen.getByText("Trop long.")).not.toHaveAttribute("lang")
  })

  it.each([["personal link", panel(null)], ["all registrations", all]])("%s: marks neither the server's sentence nor the card's own", async (_name, ui) => {
    answer(200, { message: "Demande enregistrée : tu vas recevoir ce lien." })
    const c = show(ui, "de")
    fireEvent.click(c.querySelector("button")!)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("tu vas recevoir"))
    expect(screen.getByRole("status")).not.toHaveAttribute("lang")
    answer(500, {})
    fireEvent.click(c.querySelector("button")!)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Réessaie plus tard."))
    expect(screen.getByRole("status")).not.toHaveAttribute("lang")
  })

  it("« Mes disponibilités »: says the server's refusal, unmarked", async () => {
    answer(429, { error: "Trop de tentatives." })
    const c = show(availability, "de")
    fireEvent.click(screen.getByRole("checkbox", { name: "Soir" }))
    fireEvent.submit(c.querySelector("form")!)
    expect(await screen.findByRole("alert")).not.toHaveAttribute("lang")
  })
})

it("the personal page's layout gives them their texts", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/tasks" ? myTasks : myLimits))))
  const { container } = render(await MyRegistrationsLayout({ params: Promise.resolve({ token: "t".repeat(16) }), children: <>{panel(null)}{all}{availability}{limits}{tasks}</> }))
  for (const name of ["Ton lien personnel", "Retrouver toutes mes inscriptions", "Mes disponibilités", "Mes limites", "Tâches de mes créneaux"]) expect(await screen.findByRole("heading", { name })).toBeInTheDocument()
  expect(container.innerHTML).not.toMatch(/myPage\./)
})

describe("what the routes answer in words", () => {
  it.each([["your link", panel(null)], ["all your sign-ups", all]])("%s: sent and refused, in the page's own words", async (_name, ui) => {
    for (const [status, body, code] of [[200, accepted("linkSent"), "linkSent"], [429, refused("linkSentBefore"), "linkSentBefore"]] as const) {
      answer(status, body)
      const c = show(ui)
      fireEvent.click(c.querySelector("button")!)
      await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(textsOf("replies", PSEUDO)(code)))
      expect(screen.getByRole("status")).not.toHaveAttribute("lang")
      cleanup()
    }
  })

  it("« Mes disponibilités », refused", async () => {
    answer(404, refused("linkOrSignupGone"))
    const c = show(availability)
    fireEvent.click(screen.getByRole("checkbox", { name: "[Soir]" }))
    fireEvent.submit(c.querySelector("form")!)
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(textsOf("replies", PSEUDO)("linkOrSignupGone")))
  })
})

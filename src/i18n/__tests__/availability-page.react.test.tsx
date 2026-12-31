/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, expect, it, vi } from "vitest"
import { createTranslator } from "use-intl/core"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import MyAvailabilityPage from "@/app/disponibilites/[token]/page"
import { refusalText } from "@/app/disponibilites/[token]/refusal-text"
import { applySubmission } from "@/lib/event-availability"
import { frenchCollection, refusedDaysSentence } from "@/lib/availability-answer"
import type { AppLocale } from "../locales"
import { messagesFor } from "../messages"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

// « Mes disponibilités » (#648) in the pseudo-language, in every state: a text without brackets is
// not in the catalogue. And the sentences the page writes for the server's refusals.

vi.mock("next/navigation", () => ({ useParams: () => ({ token: "abcdefghijklmnopqrstuvwx" }) }))

const TZ = "Europe/Zurich"
// The night clocks go forward (29 March) and the one they go back (25 October).
const DATES = ["2026-03-28", "2026-03-29", "2026-10-25"]
const PAST = "2020-01-01T10:00:00.000Z"
const range = (startTime: string, endTime: string) => ({ startTime, endTime })
const view = (over: object = {}) => ({
  event: { title: "Fête du village", organizationName: "Les Amis", datesLabel: "du samedi 28 mars au dimanche 25 octobre" },
  timeZone: TZ, dates: DATES, deadline: "2099-07-01T21:59:00.000Z", open: true, state: "none", days: [],
  correction: { published: false, viaCorrection: false, until: null }, contactEmail: "a@example.org", ...over,
})
const answered = [{ date: DATES[0], ranges: [range("09:00", "12:00"), range("20:00", "03:00")] }, { date: DATES[1], ranges: [] }]
const later = "2099-07-12T22:00:00Z"

/** What the organisation wrote, and the dates. */
const OWN = ["Fête du village", "Du samedi 28 mars au dimanche 25 octobre", "Les Amis", "Samedi 28 mars", "Dimanche 29 mars", "Dimanche 25 octobre", "a@example.org", "benevol.app v"]
const nothingLeftOut = () => expect(textsOutsideCatalogue(OWN)).toEqual([])

type Reply = [body: unknown, status?: number]
function show(locale: AppLocale, ...replies: Reply[]) {
  let i = 0
  vi.stubGlobal("fetch", vi.fn(async () => {
    const [body, status = 200] = replies[Math.min(i++, replies.length - 1)]
    if (body instanceof Error) throw body
    return new Response(JSON.stringify(body), { status })
  }))
  document.title = ""
  return render(<MyAvailabilityPage />, { wrapper: textsIn(locale) }).container
}
const press = (name: string | RegExp, at = 0) => fireEvent.click(screen.getAllByRole("button", { name })[at])
const choose = (name: string, at: number) => fireEvent.click(screen.getAllByLabelText(name)[at])

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("« Mes disponibilités », outside the catalogue", () => {
  it.each<[string, Reply]>([
    ["dead link", [{ organizationName: "Les Amis" }, 404]], ["dead link, no name", [{}, 404]], ["too many attempts", [{}, 429]],
    ["server error", [{}, 503]], ["offline", [new Error("offline")]], ["closed space", [{ code: "org_unavailable", contact: "a@example.org" }, 403]],
    ["not answered", [view()]], ["no deadline", [view({ deadline: null })]], ["partly answered", [view({ days: answered })]],
    ["all answered", [view({ dates: DATES.slice(0, 2), days: answered })]], ["never free", [view({ dates: [DATES[1]], days: [answered[1]] })]],
    ["deadline passed", [view({ open: false, deadline: PAST, days: answered })]], ["deadline passed, no address", [view({ open: false, deadline: PAST, contactEmail: null })]],
    ["mission given", [view({ correction: { published: true, viaCorrection: false, until: null } })]],
    ["correction after the deadline", [view({ deadline: PAST, correction: { published: true, viaCorrection: true, until: later } })]],
  ])("%s: nothing, tab title included", async (_name, reply) => {
    show("fr-x-pseudo", reply)
    expect(screen.getByRole("status").textContent).toBe("[Chargement…]")
    await screen.findByRole("heading", { level: 1 })
    await waitFor(() => expect(document.title).toMatch(/^\[/))
    nothingLeftOut()
  })

  it("the retry button: nothing", async () => {
    show("fr-x-pseudo", [{}, 503])
    fireEvent.click(await screen.findByRole("button", { name: "[Réessayer]" }))
    nothingLeftOut()
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/^\[Toujours/))
    nothingLeftOut()
  })

  it("the form, filled in, checked and saved: nothing", async () => {
    show("fr-x-pseudo", [view()], [view({ days: answered })])
    await screen.findByRole("heading", { level: 1 })
    press("[Enregistrer mes disponibilités]")
    expect(screen.getByText(/^\[Choisis au moins une date/)).toBeTruthy()
    nothingLeftOut()
    choose("[Disponible à certaines heures]", 0)
    press("[Enregistrer mes disponibilités]")
    expect(screen.getByRole("heading", { name: "[2 points à corriger]" })).toBeTruthy()
    nothingLeftOut()
    const [start, end] = document.querySelectorAll<HTMLInputElement>('input[type="time"]')
    fireEvent.change(start, { target: { value: "20:00" } })
    fireEvent.change(end, { target: { value: "03:00" } })
    expect(screen.getByText("[Fin : se termine le lendemain, dimanche 29 mars]")).toBeTruthy()
    press("[Reprendre les horaires du samedi 28 mars]")
    for (let i = 0; i < 5; i++) press(/^\[Ajouter un autre horaire/)
    await waitFor(() => expect(screen.getByText("[Horaire 6 ajouté le samedi 28 mars.]")).toBeTruthy())
    expect(screen.getByText("[6 horaires au plus par date.]")).toBeTruthy()
    nothingLeftOut()
    press(/^\[Retirer cet horaire/, 1)
    await waitFor(() => expect(screen.getByText("[Horaire 2 du samedi 28 mars retiré.]")).toBeTruthy())
    choose("[Pas disponible]", 1)
    press("[Reprendre la réponse du dimanche 29 mars]")
    press("[Pas disponible pendant tout l'événement]")
    await waitFor(() => expect(screen.getByText(/^\[Toutes les dates sont sur/)).toBeTruthy())
    nothingLeftOut()
    press("[Enregistrer mes disponibilités]")
    expect(screen.getByRole("button", { name: "[Enregistrement…]" })).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/^\[C'est enregistré/)).toBeTruthy())
    nothingLeftOut()
  })

  it.each<[string, Reply]>([
    ["too many attempts", [{ error: "Texte du serveur" }, 429]], ["unknown refusal", [{}, 500]], ["offline", [new Error("offline")]],
    ["dead link", [{ error: "Texte du serveur", code: "not_found" }, 404]], ["collection closed", [{ error: "Texte du serveur", code: "collection_closed" }, 409]],
  ])("a save refused (%s): nothing", async (_name, reply) => {
    show("fr-x-pseudo", [view()], reply)
    await screen.findByRole("heading", { level: 1 })
    choose("[Pas disponible]", 0)
    press("[Enregistrer mes disponibilités]")
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/^\[.+\]$/))
    nothingLeftOut()
  })

  it.each([[true, true], [true, false], [false, true], [false, false]])("closed during a save (mission given: %s, lost: %s): nothing", async (published, lost) => {
    const closed = view({ open: false, deadline: PAST, correction: { published, viaCorrection: false, until: null } })
    show("fr-x-pseudo", [view({ correction: { published, viaCorrection: false, until: null } })], ...(lost ? [[{ code: "deadline_passed" }, 409] as Reply] : []), [closed])
    await screen.findByRole("heading", { level: 1 })
    choose("[Pas disponible]", 0)
    press("[Enregistrer mes disponibilités]")
    await waitFor(() => expect(document.activeElement?.textContent).toMatch(published ? /^\[La période de correction/ : /^\[La date limite vient/))
    expect(document.activeElement?.textContent?.includes("n'ont pas été enregistrés")).toBe(lost)
    nothingLeftOut()
  })
})

describe("the refusals of a save, written by the page", () => {
  const t = createTranslator({ locale: "fr", messages: messagesFor("fr"), namespace: "availability" }) as unknown as Parameters<typeof refusalText>[0]
  const day = (date: string, ...ranges: [string, string][]) => ({ date, ranges: ranges.map(([start, end]) => ({ start, end })) })

  it.each([
    ["same time", [day(DATES[0], ["10:00", "10:00"])], "same_time"],
    ["hour skipped", [day(DATES[1], ["02:15", "05:00"])], "hour_skipped"],
    ["hour skipped at the end of a night", [day(DATES[0], ["20:00", "02:30"])], "hour_skipped"],
    ["hour lived twice", [day(DATES[2], ["02:15", "05:00"])], "hour_repeated"],
    ["date outside", [day("2026-05-01")], "outside_event"],
    ["overlap on a date", [day(DATES[0], ["09:00", "12:00"], ["11:30", "14:00"])], "overlap"],
    ["overlap of two nights", [day(DATES[0], ["20:00", "05:00"], ["22:00", "06:00"])], "overlap"],
    ["overlap over midnight", [day(DATES[0], ["20:00", "05:00"]), day(DATES[1], ["04:00", "08:00"])], "overlap"],
  ])("%s: the same words as the server's", (_name, days, code) => {
    const applied = applySubmission(days, [], DATES, TZ)
    if (applied.ok) throw new Error("not refused")
    expect(applied.refusal.code).toBe(code)
    expect(refusalText(t, "fr", { error: "", ...applied.refusal })).toBe(refusedDaysSentence(applied.refusal, "person"))
  })

  it("same words for a closed link, collection or deadline", () => {
    for (const [code, error] of [["not_found", frenchCollection("refused.linkNotFound")], ["collection_closed", frenchCollection("refused.closed")], ["deadline_passed", frenchCollection("refused.deadlinePassed")]]) {
      expect(refusalText(t, "fr", { code })).toBe(error)
    }
  })

  it("keeps the server's sentence for a refusal it does not know, in French only", () => {
    expect(refusalText(t, "fr", { error: "Au plus 366 dates.", code: "new_code" })).toBe("Au plus 366 dates.")
    expect(refusalText(t, "de", { error: "Au plus 366 dates." })).toBe("Tes disponibilités n'ont pas pu être enregistrées. Réessaie.")
  })
})

describe("the French texts of the page in another language", () => {
  it("marks the event and its dates, and nothing on a page in French", async () => {
    // No second language yet: the French texts under a German locale show where `lang` is set.
    const german = show("de" as AppLocale, [view()])
    await screen.findByRole("heading", { level: 1 })
    expect([...german.querySelectorAll('[lang="fr"]')].map((e) => e.textContent)).toEqual(["Fête du village", "Du samedi 28 mars au dimanche 25 octobre"])
    cleanup()
    const french = show("fr", [view()])
    await screen.findByRole("heading", { level: 1 })
    expect(french.querySelector("[lang]")).toBeNull()
  })
})

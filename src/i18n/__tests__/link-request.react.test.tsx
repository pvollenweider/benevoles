/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import LinkRequestForm from "@/components/LinkRequestForm"
import LinkNotWorking from "@/components/public/LinkNotWorking"
import linkRequest from "../../../messages/fr/public/link-request.json"
import { textsOutsideCatalogue } from "../outside-catalogue"
import type { AppLocale } from "../locales"
import { textsIn } from "../testing"

// The request of a lost link and « Ce lien ne fonctionne pas » (#648), in the pseudo-language.
const pseudo = { wrapper: textsIn("fr-x-pseudo") }
const french = { wrapper: textsIn("fr") }
// No second language yet: the French texts under a German locale show where `lang` is set.
const german = { wrapper: textsIn("de" as AppLocale) }
/** The answer to the request; the other status region voices the field's error. */
const answerRegion = () => screen.getAllByRole("status").at(-1)!
const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })))
const send = (address = "lea@example.org") => {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: address } })
  fireEvent.click(screen.getByRole("button"))
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("the request of a personal link, outside the catalogue", () => {
  it.each(["invalid", "lost"] as const)("%s: nothing, with a missing then an incomplete address", (variant) => {
    render(<LinkRequestForm variant={variant} />, pseudo)
    expect(textsOutsideCatalogue([])).toEqual([])
    for (const address of ["", "lea@"]) {
      send(address)
      expect(screen.getByRole("textbox")).toHaveAccessibleDescription(/^\[/)
      expect(textsOutsideCatalogue([])).toEqual([])
    }
  })

  it.each([["", "Indique l'adresse email utilisée pour t'inscrire."], ["lea@", "Indique une adresse email complète."]])("voices the error of « %s » when Enter is pressed in the field, which already has the focus", async (address, error) => {
    render(<LinkRequestForm />, french)
    const field = screen.getByRole("textbox")
    fireEvent.change(field, { target: { value: address } })
    field.focus()
    fireEvent.submit(field.closest("form")!)
    await waitFor(() => expect(screen.getAllByRole("status")[0]).toHaveTextContent(error))
    expect(field).toHaveFocus()
    expect(field).toHaveAccessibleDescription(error)
    // Corrected: nothing stale is left to read.
    fireEvent.change(field, { target: { value: "lea@example.org" } })
    for (const status of screen.getAllByRole("status")) expect(status).toBeEmptyDOMElement()
  })

  it("removes the last answer once a new address is refused", async () => {
    answer(200, { ok: true, message: linkRequest.sent })
    render(<LinkRequestForm />, french)
    send()
    await waitFor(() => expect(answerRegion()).toHaveTextContent(/^Demande enregistrée/))
    send("lea@")
    expect(answerRegion()).toBeEmptyDOMElement()
  })

  it("lets the field say its error when the button was pressed: focus goes to it", async () => {
    render(<LinkRequestForm />, french)
    const field = screen.getByRole("textbox")
    let described: string | null = null
    field.addEventListener("focus", () => { described = field.getAttribute("aria-describedby") })
    screen.getByRole("button").focus()
    fireEvent.click(screen.getByRole("button"))
    expect(field).toHaveFocus()
    expect(described, "the error is there when the focus arrives").not.toBeNull()
    await new Promise((resolve) => requestAnimationFrame(resolve))
    for (const status of screen.getAllByRole("status")) expect(status).toBeEmptyDOMElement()
  })

  it("while it is sent, once accepted, and without a network: nothing", async () => {
    let give!: (r: Response) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { give = resolve })))
    render(<LinkRequestForm />, pseudo)
    send()
    expect(textsOutsideCatalogue([])).toEqual([])
    give(new Response(JSON.stringify({ ok: true, message: linkRequest.sent })))
    await waitFor(() => expect(answerRegion()).toHaveTextContent(/^\[.+\]$/))
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline") }))
    send()
    await waitFor(() => expect(answerRegion()).toHaveClass("text-red-700"))
    expect(textsOutsideCatalogue([])).toEqual([])
  })

  it("says the server's refusal, already in the page's language, and its own text without one", async () => {
    answer(429, { error: "Trop de tentatives. Réessaie dans une heure." })
    render(<LinkRequestForm />, german)
    send()
    await waitFor(() => expect(answerRegion()).toHaveTextContent("Trop de tentatives. Réessaie dans une heure."))
    expect(answerRegion()).not.toHaveAttribute("lang")
    answer(500, {})
    send()
    await waitFor(() => expect(answerRegion()).toHaveTextContent("La demande n'a pas abouti. Réessaie plus tard."))
    expect(answerRegion()).not.toHaveAttribute("lang")
  })

  it("says in French the very answer of the server", async () => {
    answer(200, { ok: true, message: linkRequest.sent })
    render(<LinkRequestForm />, french)
    send()
    await waitFor(() => expect(answerRegion().textContent).toBe(linkRequest.sent))
  })
})

describe("« Ce lien ne fonctionne pas », outside the catalogue", () => {
  it("nothing with its own reason", () => {
    document.title = "Mes inscriptions"
    render(<LinkNotWorking token="tok" refusal={null} stoppable={[]} />, pseudo)
    expect(document.title).toMatch(/^\[Ce lien ne fonctionne pas\]/)
    expect(textsOutsideCatalogue([])).toEqual([])
  })

  it("says the server's reason, already in the page's language, or its own", () => {
    const { rerender, container } = render(<LinkNotWorking token="tok" refusal={null} stoppable={[]} />, german)
    expect(container.querySelector("[lang]")).toBeNull()
    rerender(<LinkNotWorking token="tok" refusal={{ error: "Lien annulé." }} stoppable={[]} />)
    expect(screen.getByText("Lien annulé.")).not.toHaveAttribute("lang")
    // A reason the page knows is its own sentence.
    rerender(<LinkNotWorking token="tok" refusal={{ error: "Autre", reply: "notFound" }} stoppable={[]} />)
    expect(screen.getByText("Inscription introuvable ou déjà annulée.")).not.toHaveAttribute("lang")
  })
})

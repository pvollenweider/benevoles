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
import { LINK_REQUEST_RESPONSE } from "@/lib/personal-link"
import { textsOutsideCatalogue } from "../outside-catalogue"
import type { AppLocale } from "../locales"
import { textsIn } from "../testing"

// The request of a lost link and « Ce lien ne fonctionne pas » (#648), in the pseudo-language.
const pseudo = { wrapper: textsIn("fr-x-pseudo") }
const french = { wrapper: textsIn("fr") }
// No second language yet: the French texts under a German locale show where `lang` is set.
const german = { wrapper: textsIn("de" as AppLocale) }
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

  it("while it is sent, once accepted, and without a network: nothing", async () => {
    let give!: (r: Response) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { give = resolve })))
    render(<LinkRequestForm />, pseudo)
    send()
    expect(textsOutsideCatalogue([])).toEqual([])
    give(new Response(JSON.stringify({ ok: true, message: LINK_REQUEST_RESPONSE })))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/^\[.+\]$/))
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline") }))
    send()
    await waitFor(() => expect(screen.getByRole("status")).toHaveClass("text-red-700"))
    expect(textsOutsideCatalogue([])).toEqual([])
  })

  it("marks the server's refusal as French, and says its own text without one", async () => {
    answer(429, { error: "Trop de tentatives. Réessaie dans une heure." })
    render(<LinkRequestForm />, german)
    send()
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Trop de tentatives. Réessaie dans une heure."))
    expect(screen.getByRole("status")).toHaveAttribute("lang", "fr")
    answer(500, {})
    send()
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("La demande n'a pas abouti. Réessaie plus tard."))
    expect(screen.getByRole("status")).not.toHaveAttribute("lang")
  })

  it("says in French the very answer of the server", async () => {
    answer(200, { ok: true, message: LINK_REQUEST_RESPONSE })
    render(<LinkRequestForm />, french)
    send()
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(LINK_REQUEST_RESPONSE))
  })
})

describe("« Ce lien ne fonctionne pas », outside the catalogue", () => {
  it("nothing with its own reason", () => {
    render(<LinkNotWorking token="tok" message={null} stoppable={[]} />, pseudo)
    expect(textsOutsideCatalogue([])).toEqual([])
  })

  it("marks the server's reason as French, never its own", () => {
    const { rerender, container } = render(<LinkNotWorking token="tok" message={null} stoppable={[]} />, german)
    expect(container.querySelector("[lang]")).toBeNull()
    rerender(<LinkNotWorking token="tok" message="Lien annulé." stoppable={[]} />)
    expect(screen.getByText("Lien annulé.")).toHaveAttribute("lang", "fr")
  })
})

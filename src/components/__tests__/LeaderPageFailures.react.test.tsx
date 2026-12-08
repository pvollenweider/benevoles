// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react"

// The leader's page (#1593): only a 404 says the link is dead. Too many attempts, a server error
// and a lost connection each have their own heading and a « Réessayer » button.

vi.mock("next/navigation", () => ({ useParams: () => ({ token: "lead-buvette-0001" }) }))

import LeaderPage from "@/app/leader/[token]/page"

const answer = (status: number, body: unknown) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body })
const page = { event: { title: "Fête", slug: "fete" }, roleName: "Bar", leaderName: "Sam", registrations: [] }

function stubFetch(...responses: (() => Promise<unknown>)[]) {
  const fetchMock = vi.fn()
  for (const r of responses) fetchMock.mockImplementationOnce(r)
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

describe("LeaderPage failures", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("says « Lien introuvable » for a 404, without a retry button", async () => {
    stubFetch(() => answer(404, { error: "Lien introuvable." }))
    render(<LeaderPage />)
    expect(await screen.findByRole("heading", { level: 1, name: "Lien introuvable" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument()
  })

  it.each([
    ["too many attempts (429)", () => answer(429, { error: "Trop de tentatives." }), "Trop de tentatives"],
    ["a server error (500)", () => answer(500, { error: "Erreur" }), "Page indisponible pour le moment"],
    ["a rejected fetch", () => Promise.reject(new TypeError("Failed to fetch")), "Connexion impossible"],
  ])("does not say the link is dead for %s, and offers to try again", async (_case, response, heading) => {
    stubFetch(response)
    render(<LeaderPage />)
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument()
    expect(screen.queryByText("Lien introuvable")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument()
    // The title is set in an effect after the heading renders, and jsdom keeps the previous case's
    // title until then: wait for it instead of reading it at once.
    await waitFor(() => expect(document.title).toContain(heading))
  })

  it("shows the roster after a successful retry, with focus on its title", async () => {
    const fetchMock = stubFetch(() => answer(429, {}), () => answer(200, page))
    render(<LeaderPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }))
    const title = await screen.findByRole("heading", { level: 1, name: "Responsable · Bar" })
    await waitFor(() => expect(title).toHaveFocus())
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("says so in a status message when the retry fails again", async () => {
    stubFetch(() => Promise.reject(new TypeError("offline")), () => Promise.reject(new TypeError("offline")))
    render(<LeaderPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }))
    expect(await screen.findByText("Toujours impossible de charger la page. Réessayez dans un moment.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1, name: "Connexion impossible" })).toBeInTheDocument()
  })
})

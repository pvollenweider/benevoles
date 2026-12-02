// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup } from "@testing-library/react"

// The poste leader's page (#1594): « N bénévoles inscrits » counts people, not registrations,
// like the sector view (leaderRosterCount). People on a waiting list count, as they do there.

vi.mock("next/navigation", () => ({ useParams: () => ({ token: "lead-buvette-0001" }) }))

import LeaderPage from "@/app/leader/[token]/page"

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

const reg = (id: string, firstName: string, label: string, startTime: string, status = "active") => ({
  id, status, comment: null,
  volunteer: { firstName, lastName: "Martin", email: `${firstName.toLowerCase()}@example.org`, phone: "" },
  shift: { label, date: "2030-07-06T00:00:00.000Z", startTime, endTime: "12:00" },
})

function renderWith(registrations: ReturnType<typeof reg>[]) {
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(json({ event: { title: "Fête", slug: "fete" }, roleName: "Bar", leaderName: "Sam", registrations }))))
  render(<LeaderPage />)
}

describe("LeaderPage people count", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("counts one person on two shifts once", async () => {
    renderWith([reg("r1", "Ana", "Bar matin", "08:00"), reg("r2", "Ana", "Bar soir", "18:00")])
    expect(await screen.findByText("1 bénévole inscrit")).toBeInTheDocument()
  })

  it("counts people, a person on a waiting list included", async () => {
    renderWith([
      reg("r1", "Ana", "Bar matin", "08:00"),
      reg("r2", "Ana", "Bar soir", "18:00"),
      reg("r3", "Léo", "Bar soir", "18:00", "waiting"),
    ])
    expect(await screen.findByText("2 bénévoles inscrits")).toBeInTheDocument()
  })

  it("says 0 bénévole inscrit when nobody is signed up", async () => {
    renderWith([])
    expect(await screen.findByText("0 bénévole inscrit")).toBeInTheDocument()
  })
})

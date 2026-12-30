/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import MyWorkloadCard from "@/components/public/MyWorkloadCard"
import ReplacementPoolCard from "@/components/public/ReplacementPoolCard"
import { TeamNameProvider } from "@/components/public/TeamNameContext"
import type { WorkloadFact } from "@/lib/workload-view"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"
import MyRegistrationsLayout from "@/app/my/[token]/layout"

vi.mock("@/lib/event-kind-server", () => ({ kindOfPersonalLink: async () => "benevolat" }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// « Pauses et charge » and « Dépanner l'équipe » on the personal page (#648).
const PSEUDO = "fr-x-pseudo" as AppLocale
const at = (iso: string) => Date.parse(iso)
const facts: WorkloadFact[] = [
  { kind: "incomplete" },
  { kind: "finding", policy: { timeZone: "Europe/Zurich" }, finding: { rule: "travel", serviceDay: "2031-07-05", start: at("2031-07-05T10:00:00Z"), end: at("2031-07-05T10:10:00Z"), minutes: 10, limit: 30, shiftIds: [], places: ["Gare", "Salle"] } },
]
const workload = (contactEmail: string | null, locale = PSEUDO) =>
  render(<TeamNameProvider value="Asso"><MyWorkloadCard facts={facts} contactEmail={contactEmail} /></TeamNameProvider>, { wrapper: textsIn(locale) })

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("« Pauses et charge »", () => {
  it.each(["org@x.ch", null])("has no text outside the catalogue (address: %s)", (email) => {
    workload(email)
    expect(textsOutsideCatalogue(["Asso", "samedi 5 juillet", "Gare", "Salle"])).toEqual([])
  })
})

describe("« Dépanner l'équipe »", () => {
  it.each([200, 404, 409, 429, 500, null])("has no text outside the catalogue (answer: %s)", async (status) => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init?.method) return new Response(JSON.stringify({ available: true, joined: false }))
      if (status === null) throw new Error("offline")
      return new Response("{}", { status })
    }))
    render(<ReplacementPoolCard token={"t".repeat(16)} />, { wrapper: textsIn(PSEUDO) })
    fireEvent.click(await screen.findByRole("checkbox"))
    expect(textsOutsideCatalogue([])).toEqual([])
    await waitFor(() => expect(screen.getByRole(status === 200 ? "status" : "alert")).toHaveTextContent(/^\[/))
    expect(textsOutsideCatalogue([])).toEqual([])
  })
})

it("the page's layout gives both cards their texts", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ available: true, joined: false }))))
  render(await MyRegistrationsLayout({ params: Promise.resolve({ token: "t".repeat(16) }), children: <><MyWorkloadCard facts={facts} contactEmail={null} /><ReplacementPoolCard token={"t".repeat(16)} /></> }))
  expect(await screen.findByRole("heading", { name: "Dépanner l'équipe" })).toBeInTheDocument()
  expect(screen.getByRole("heading", { name: "Pauses et charge" })).toBeInTheDocument()
})

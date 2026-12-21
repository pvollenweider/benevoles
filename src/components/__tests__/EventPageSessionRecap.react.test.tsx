// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}))

import EventPageClient, { type EventData } from "@/app/[eventSlug]/EventPageClient"

// A volunteer in session (#1596) has their held shifts in the selection. The recap lists only the
// shifts being added, under « Créneaux que tu ajoutes »: a held shift that is now full with a
// waiting list is never shown as « Liste d'attente », nor any held shift as « Place disponible ».
// The held shifts still count in the overlap notice.

const shift = (id: string, startTime: string, endTime: string, over: Record<string, unknown> = {}) => ({
  id, roleName: id, label: id, description: null, date: "2030-06-01T00:00:00.000Z", startTime, endTime,
  capacity: 2, registered: 0, spotsLeft: 2, status: "open", locationDetails: null, displayOrder: 0,
  waitlistEnabled: false, minAge: null, colorKey: null, ...over,
})

const baseEvent = {
  id: "evt-1", slug: "fete", title: "Fête d'été", organizationName: "Org", description: null, location: "Genève",
  startDate: "2030-06-01T00:00:00.000Z", endDate: "2030-06-01T00:00:00.000Z", publicInstructions: null,
  confirmationMessage: null, requirePhone: false, registrationsOpen: true, registrationOpensAt: null, registrationClosesAt: null,
  timeZone: "Europe/Zurich", accentColorKey: null, showSchedule: [], volunteerCharter: null, hasOrgInsurance: true, pages: [], questions: [],
  volunteerConventionEnabled: false, overlapsAllowed: false, publicShiftView: "liste" as const,
  shifts: [
    // Held and confirmed, now full with a waiting list.
    shift("Accueil", "10:00", "12:00", { status: "full", registered: 2, spotsLeft: 0, waitlistEnabled: true }),
    shift("Soir", "18:00", "20:00"),
  ],
} satisfies EventData

const held = baseEvent.shifts[0]
const registrations = [{
  id: "r-1", editToken: "tok-accueil", status: "active",
  shift: { id: held.id, label: held.label, roleName: held.roleName, date: held.date, startTime: held.startTime, endTime: held.endTime },
}]

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

function stubSession() {
  vi.stubGlobal("fetch", vi.fn((url: string) => {
    if (url === "/api/public/registrations/tok-accueil") {
      return Promise.resolve(json({ registrations, volunteer: { firstName: "Chloé", lastName: "Roy", email: "c@example.com" } }))
    }
    return Promise.resolve(json({}))
  }))
}

/** Waits for the session, picks `name` in the list view and opens the form. */
async function addAndContinue(name: string) {
  await screen.findAllByRole("button", { name: /Annuler le créneau Accueil/ })
  const list = screen.getByRole("list", { name: /Créneaux du/ })
  fireEvent.click(within(list).getByRole("button", { name: new RegExp(`^\\d\\dh.*${name}`) }))
  fireEvent.click(screen.getAllByRole("button", { name: /^Continuer/ })[0])
  await screen.findByRole("heading", { name: "Tes informations" })
}

/** Both recaps (sidebar and card are in the DOM; jsdom applies no CSS), as their containers. */
const recaps = () =>
  screen.getAllByRole("heading", { name: /^Créneaux que tu ajoutes/ }).map((h) => h.parentElement as HTMLElement)

describe("EventPageClient — recap of a volunteer in session (#1596)", () => {
  beforeEach(() => localStorage.setItem("benevoles_token_fete", "tok-accueil"))
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear() })

  it("lists only the shift being added, never the held one as « Liste d'attente »", async () => {
    stubSession()
    render(<EventPageClient orgSlug="org" eventSlug="fete" initialEvent={baseEvent} />)
    await addAndContinue("Soir")

    expect(recaps()).toHaveLength(2)
    for (const recap of recaps()) {
      expect(within(recap).getByRole("heading")).toHaveTextContent(/^Créneaux que tu ajoutes · 1 créneau, 2 h au total$/)
      const items = within(recap).getAllByRole("listitem")
      expect(items).toHaveLength(1)
      expect(items[0]).toHaveTextContent("Soir")
      expect(items[0]).toHaveTextContent("Place disponible")
      expect(recap).not.toHaveTextContent("Accueil")
      expect(recap).not.toHaveTextContent("Liste d'attente")
    }
    expect(screen.queryByRole("heading", { name: /^Tes créneaux/ })).toBeNull()
  })

  it("still warns about an overlap with a held shift when the event allows overlaps", async () => {
    stubSession()
    const overlapping = { ...baseEvent, overlapsAllowed: true, shifts: [baseEvent.shifts[0], shift("Soir", "11:00", "13:00")] }
    render(<EventPageClient orgSlug="org" eventSlug="fete" initialEvent={overlapping} />)
    await addAndContinue("Soir")

    const block = document.getElementById("signup-recap-allowed-overlaps")!
    expect(block).toHaveTextContent("en même temps que ton créneau « Accueil » pendant 1 h")
    for (const recap of recaps()) expect(within(recap).getAllByRole("listitem")).toHaveLength(1)
  })
})

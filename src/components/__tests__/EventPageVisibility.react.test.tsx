// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}))

import EventPageClient, { type EventData } from "@/app/[eventSlug]/EventPageClient"

// « Visibilité » on the sign-up form: by name or « anonyme », to choose, nothing chosen beforehand.

const baseEvent = {
  id: "evt-1", slug: "fete", title: "Fête d'été", organizationName: "Org", description: null, location: null,
  startDate: "2030-06-01T00:00:00.000Z", endDate: "2030-06-01T00:00:00.000Z", publicInstructions: null,
  confirmationMessage: null, requirePhone: false, registrationsOpen: true, registrationOpensAt: null, registrationClosesAt: null,
  timeZone: "Europe/Zurich", accentColorKey: null, showSchedule: [], volunteerCharter: null, hasOrgInsurance: true,
  volunteerConventionEnabled: false, pages: [], questions: [], shiftRosterEnabled: true,
  shifts: [{
    id: "s1", roleName: "Bar", label: "Bar", description: null, date: "2030-06-01T00:00:00.000Z",
    startTime: "10:00", endTime: "12:00", capacity: 2, registered: 0, spotsLeft: 2, status: "open",
    locationDetails: null, displayOrder: 0, waitlistEnabled: false, minAge: null, colorKey: null,
  }],
} satisfies EventData

const field = (id: string) => document.getElementById(id) as HTMLInputElement
const byName = () => field("reg-visibility-name")
const anonymous = () => field("reg-visibility-anonymous")

async function openForm(event: EventData = baseEvent) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({}) })
  vi.stubGlobal("fetch", fetchMock)
  render(<EventPageClient orgSlug="org" eventSlug="fete" initialEvent={event} />)
  fireEvent.click(document.querySelector<HTMLElement>('[data-shift-id="s1"]')!)
  fireEvent.click(screen.getAllByRole("button", { name: /^Continuer/ })[0])
  await screen.findByRole("heading", { name: "Tes informations" })
  return fetchMock
}

function fill(over: Record<string, string> = {}) {
  const values = { "reg-firstname": "Aline", "reg-lastname": "Martin", "reg-email": "aline@example.org", ...over }
  for (const [id, value] of Object.entries(values)) fireEvent.change(field(id), { target: { value } })
  fireEvent.click(screen.getByRole("checkbox", { name: /J'accepte que l'association/ }))
}

async function sentAfterSubmit(fetchMock: ReturnType<typeof vi.fn>) {
  const calls = () => fetchMock.mock.calls.filter(([url, init]) => String(url).includes("/api/public/registrations") && init?.method === "POST")
  fireEvent.submit(field("reg-email").closest("form")!)
  await waitFor(() => expect(calls()).toHaveLength(1))
  return JSON.parse(calls()[0][1].body)
}

describe("« Visibilité » on the sign-up form", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear() })

  it("two required radios, none chosen, the first one the name typed", async () => {
    await openForm()
    expect(screen.getByRole("group", { name: /^Visibilité/ })).toBeInTheDocument()
    for (const radio of [byName(), anonymous()]) {
      expect(radio).toBeRequired()
      expect(radio).not.toBeChecked()
      expect(radio).toHaveAttribute("aria-invalid", "false")
    }
    expect(byName()).toHaveAccessibleName("Mon prénom et l'initiale de mon nom")
    expect(anonymous()).toHaveAccessibleName("Bénévole anonyme")
    fill()
    expect(byName()).toHaveAccessibleName("Aline, initiale M")
  })

  it("not chosen: said under the group and tied to both radios, gone once one is chosen", async () => {
    await openForm()
    expect(byName().validity.valueMissing).toBe(true)
    fireEvent.invalid(byName())
    for (const radio of [byName(), anonymous()]) {
      expect(radio).toHaveAttribute("aria-invalid", "true")
      expect(radio).toHaveAccessibleDescription("Choisis comment les autres te voient.")
    }
    fireEvent.click(anonymous())
    expect(screen.queryByText("Choisis comment les autres te voient.")).toBeNull()
    expect(byName()).toHaveAttribute("aria-invalid", "false")
  })

  it.each([["name", true], ["anonymous", false]] as const)("sends the answer and its text's version (%s)", async (choice, visible) => {
    const fetchMock = await openForm()
    fill()
    fireEvent.click(field(`reg-visibility-${choice}`))
    expect(await sentAfterSubmit(fetchMock)).toMatchObject({ rosterNameVisible: visible, rosterNoticeVersion: "2026-12-28" })
  })

  it("an event that does not show who signed up: no field, nothing sent", async () => {
    const fetchMock = await openForm({ ...baseEvent, shiftRosterEnabled: false })
    expect(byName()).toBeNull()
    fill()
    const body = await sentAfterSubmit(fetchMock)
    expect(body).not.toHaveProperty("rosterNameVisible")
    expect(body).not.toHaveProperty("rosterNoticeVersion")
  })

  it("under 18: a sentence instead, and a name chosen before the birth date is not sent", async () => {
    const event: EventData = { ...baseEvent, shifts: [{ ...baseEvent.shifts[0], minAge: 14 }] }
    const fetchMock = await openForm(event)
    fireEvent.click(byName())
    fill({ "reg-birthdate": "2014-01-01" })
    expect(byName()).toBeNull()
    expect(screen.getByText("Les noms des bénévoles de moins de 18 ans ne sont jamais montrés aux autres bénévoles.")).toBeInTheDocument()
    expect(await sentAfterSubmit(fetchMock)).not.toHaveProperty("rosterNameVisible")
  })
})

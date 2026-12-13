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

// What a screen reader is given on the sign-up form (#1707, heard with VoiceOver): the convention
// button keeps its own name instead of the sentence around it, and a required field is not said
// invalid before the browser or the form has refused it.

const baseEvent = {
  id: "evt-1", slug: "fete", title: "Fête d'été", organizationName: "Org", description: null, location: null,
  startDate: "2030-06-01T00:00:00.000Z", endDate: "2030-06-01T00:00:00.000Z", publicInstructions: null,
  confirmationMessage: null, requirePhone: false, registrationsOpen: true, registrationOpensAt: null, registrationClosesAt: null,
  timeZone: "Europe/Zurich", accentColorKey: null, showSchedule: [], volunteerCharter: null, hasOrgInsurance: true,
  volunteerConventionEnabled: true, pages: [], questions: [],
  shifts: [{
    id: "s1", roleName: "Bar", label: "Bar", description: null, date: "2030-06-01T00:00:00.000Z",
    startTime: "10:00", endTime: "12:00", capacity: 2, registered: 0, spotsLeft: 2, status: "open",
    locationDetails: null, displayOrder: 0, waitlistEnabled: false, minAge: null, colorKey: null,
  }],
} satisfies EventData

const json = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const field = (id: string) => document.getElementById(id) as HTMLInputElement

async function openForm(event: EventData = baseEvent) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({})))
  render(<EventPageClient orgSlug="org" eventSlug="fete" initialEvent={event} />)
  fireEvent.click(document.querySelector<HTMLElement>('[data-shift-id="s1"]')!)
  fireEvent.click(screen.getAllByRole("button", { name: /^Continuer/ })[0])
  const heading = await screen.findByRole("heading", { name: "Tes informations" })
  await waitFor(() => expect(heading).toHaveFocus())
}

describe("sign-up form, as given to a screen reader", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear() })

  it("names the convention button by its own words, outside any label", async () => {
    await openForm()
    const button = screen.getByRole("button", { name: "convention des bénévoles" })
    expect(button.closest("label")).toBeNull()
    expect(button).toHaveAccessibleName("convention des bénévoles")
  })

  it("names the convention box by the whole sentence, and its words still tick it", async () => {
    await openForm()
    const box = screen.getByRole("checkbox", { name: "J'ai lu et j'accepte la convention des bénévoles" })
    expect(box).toBe(field("reg-charter"))
    expect(box).not.toBeChecked()
    fireEvent.click(screen.getByText("J'ai lu et j'accepte la"))
    expect(box).toBeChecked()
  })

  it("says the required fields valid until they are refused", async () => {
    await openForm()
    for (const id of ["reg-firstname", "reg-lastname", "reg-email", "reg-phone"]) {
      expect(field(id)).toHaveAttribute("aria-invalid", "false")
    }
  })

  it("says a field invalid once the browser refuses it, and valid again when typed in", async () => {
    await openForm()
    fireEvent.invalid(field("reg-firstname"))
    fireEvent.invalid(field("reg-email"))
    expect(field("reg-firstname")).toHaveAttribute("aria-invalid", "true")
    expect(field("reg-email")).toHaveAttribute("aria-invalid", "true")
    expect(field("reg-lastname")).toHaveAttribute("aria-invalid", "false")

    fireEvent.change(field("reg-firstname"), { target: { value: "Léa" } })
    expect(field("reg-firstname")).toHaveAttribute("aria-invalid", "false")
    expect(field("reg-email")).toHaveAttribute("aria-invalid", "true")
  })

  it("marks and focuses a required phone made of spaces only", async () => {
    await openForm({ ...baseEvent, requirePhone: true })
    fireEvent.change(field("reg-firstname"), { target: { value: "Léa" } })
    fireEvent.change(field("reg-lastname"), { target: { value: "Martin" } })
    fireEvent.change(field("reg-email"), { target: { value: "lea@example.org" } })
    fireEvent.change(field("reg-phone"), { target: { value: "   " } })
    fireEvent.click(screen.getByRole("checkbox", { name: /convention des bénévoles/ }))
    fireEvent.click(screen.getByRole("checkbox", { name: /J'accepte que l'association/ }))
    fireEvent.submit(field("reg-phone").closest("form")!)

    await waitFor(() => expect(field("reg-phone")).toHaveFocus())
    expect(field("reg-phone")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByText("Le téléphone est obligatoire pour cet événement.")).toBeInTheDocument()
  })

  // #1719: VoiceOver read the full stop after the button as an item of its own.
  it("keeps the full stop after the convention button out of what a screen reader reads", async () => {
    await openForm()
    const stop = document.querySelector("#reg-charter-text > span[aria-hidden]")
    expect(stop).toHaveTextContent(".")
    expect(stop).toHaveAttribute("aria-hidden", "true")
  })

  // #1719: the browser's bubble is in the browser's language and does not name the field.
  it("names in French the first field the browser refuses, under it and tied to it", async () => {
    await openForm()
    // The browser sends one event per refused field, in the order of the form.
    for (const id of ["reg-firstname", "reg-lastname", "reg-email"]) fireEvent.invalid(field(id))

    const line = screen.getByText("Indique ton prénom.")
    expect(line).toHaveAttribute("id", "reg-firstname-error")
    expect(field("reg-firstname")).toHaveAccessibleDescription("Indique ton prénom.")
    expect(screen.queryByText("Indique ton nom.")).not.toBeInTheDocument()
    expect(field("reg-lastname")).not.toHaveAttribute("aria-describedby")
  })

  it("moves the sentence to the next refused field at the next send, and drops it when the field is typed in", async () => {
    await openForm()
    fireEvent.invalid(field("reg-firstname"))
    await new Promise((r) => setTimeout(r, 5)) // the next send is a later task
    fireEvent.change(field("reg-firstname"), { target: { value: "Léa" } })
    expect(screen.queryByText("Indique ton prénom.")).not.toBeInTheDocument()
    expect(field("reg-firstname")).not.toHaveAttribute("aria-describedby")

    fireEvent.invalid(field("reg-lastname"))
    expect(field("reg-lastname")).toHaveAccessibleDescription("Indique ton nom.")
    await new Promise((r) => setTimeout(r, 5))
    fireEvent.change(field("reg-lastname"), { target: { value: "Martin" } })
    fireEvent.change(field("reg-email"), { target: { value: "lea" } })
    fireEvent.invalid(field("reg-email"))
    expect(field("reg-email")).toHaveAccessibleDescription("L'adresse email n'est pas valide (exemple : nom@domaine.ch).")
  })

  it("says a refused custom question through its own error line, named by its label", async () => {
    await openForm({ ...baseEvent, questions: [{ id: "q1", label: "Taille de t-shirt", type: "text", required: true, options: [], parentId: null, showWhen: null }] } as unknown as EventData)
    fireEvent.invalid(field("q-q1"))
    expect(field("q-q1")).toHaveAccessibleDescription("Remplis le champ « Taille de t-shirt ».")
    expect(field("q-q1")).toHaveAttribute("aria-invalid", "true")
  })
})

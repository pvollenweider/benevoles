/**
 * @vitest-environment jsdom
 */
import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@/i18n/testing-render"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }))

import EventPageClient, { type EventData } from "@/app/[eventSlug]/EventPageClient"

// A refused send moves focus to the field to correct, marked invalid and described by the message:
// a screen reader hears the reason again at each send, even when it is the same.
const shift = (id: string, over: object = {}) => ({
  id, roleName: id, label: id, description: null, date: "2030-06-01T00:00:00.000Z", startTime: "10:00", endTime: "12:00",
  capacity: 2, registered: 0, spotsLeft: 2, status: "open", locationDetails: null, displayOrder: 0, waitlistEnabled: false, minAge: null, colorKey: null, ...over,
})
const question = (id: string, type: string, over: object = {}) => ({ id, label: `Question ${id}`, type, options: ["A", "B"], required: false, minValue: null, maxValue: null, parentId: null, showIfValues: [], roleNames: [], ...over })
const base = {
  id: "e", slug: "fete", title: "Fête", organizationName: "Asso", description: null, location: null, latitude: null, longitude: null,
  startDate: "2030-06-01T00:00:00.000Z", endDate: "2030-06-01T00:00:00.000Z", publicInstructions: null, confirmationMessage: null,
  requirePhone: false, registrationsOpen: true, registrationOpensAt: null, registrationClosesAt: null, timeZone: "Europe/Zurich",
  accentColorKey: null, showSchedule: [], volunteerCharter: null, hasOrgInsurance: true, pages: [], questions: [], shifts: [shift("Bar")],
}
const field = (id: string) => document.getElementById(id) as HTMLInputElement
const fill = (values: Record<string, string>) => { for (const [id, value] of Object.entries(values)) fireEvent.change(field(id), { target: { value } }) }
const accept = () => { fireEvent.click(field("reg-charter")); fireEvent.click(field("reg-consent")) }
const contact = { "reg-firstname": "Léa", "reg-lastname": "Dor", "reg-email": "lea@example.org" }
const send = () => fireEvent.submit(document.querySelector("form")!)

async function openForm(event: object = {}) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })))
  const { container } = render(<EventPageClient orgSlug="asso" eventSlug="fete" initialEvent={{ ...base, ...event } as unknown as EventData} />)
  const shifts = ((event as { shifts?: { id: string }[] }).shifts ?? base.shifts).map((s) => s.id)
  for (const id of shifts) fireEvent.click(container.querySelector(`[data-shift-id="${id}"]`)!)
  fireEvent.click(container.querySelector("[data-continue]")!)
  await waitFor(() => expect(field("reg-firstname")).not.toBeNull())
  await act(async () => { await new Promise((done) => setTimeout(done, 30)) })
}

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); vi.unstubAllGlobals() })

describe("a refused send", () => {
  it.each([
    ["the convention", {}, () => {}, "reg-charter", /convention des bénévoles/],
    ["the consent", {}, () => fireEvent.click(field("reg-charter")), "reg-consent", /accord sur tes données/],
    ["a missing last name", {}, () => { accept(); fill({ "reg-firstname": "Léa" }) }, "reg-lastname", /obligatoires/],
    ["a phone of spaces", { requirePhone: true }, () => { accept(); fill({ ...contact, "reg-phone": " " }) }, "reg-phone", /téléphone est obligatoire/],
    ["a phone too long", {}, () => { accept(); fill({ ...contact, "reg-phone": "1".repeat(60) }) }, "reg-phone", /50 caractères/],
    ["a comment too long", {}, () => { accept(); fill({ ...contact, "reg-comment": "x".repeat(2001) }) }, "reg-comment", /2000 caractères/],
    ["no birth date", { shifts: [shift("Bar", { minAge: 18 })] }, () => { accept(); fill(contact) }, "reg-birthdate", /Date de naissance requise/],
    ["too young", { shifts: [shift("Bar", { minAge: 18 })] }, () => { accept(); fill({ ...contact, "reg-birthdate": "2020-01-01" }) }, "reg-birthdate", /à partir de 18 ans/],
  ] as [string, object, () => void, string, RegExp][])("for %s: its field takes focus, marked and described, at each send", async (_, event, prepare, id, message) => {
    await openForm(event)
    prepare()
    for (let i = 0; i < 2; i++) {
      act(() => (document.activeElement as HTMLElement).blur())
      send()
      await waitFor(() => expect(field(id)).toHaveFocus())
      expect(field(id)).toHaveAttribute("aria-invalid", "true")
      expect(field(id)).toHaveAccessibleDescription(message)
    }
  })

  it("the mark and the description go once the field changes", async () => {
    await openForm({ requirePhone: true })
    accept()
    fill({ ...contact, "reg-phone": " " })
    send()
    await waitFor(() => expect(field("reg-phone")).toHaveAttribute("aria-invalid", "true"))
    fill({ "reg-phone": "079" })
    expect(field("reg-phone")).toHaveAttribute("aria-invalid", "false")
    expect(field("reg-phone")).not.toHaveAttribute("aria-describedby")
  })

  it("an answer condition on a question of choices: its first choice takes focus", async () => {
    await openForm({ questions: [question("q1", "yesno")], shifts: [shift("Navette", { reservedAnswer: { questionId: "q1", questionLabel: "Permis", answers: ["Oui"] } })] })
    accept()
    fill(contact)
    send()
    await waitFor(() => expect(field("q-q1-0")).toHaveFocus())
    expect(document.getElementById("q-q1-error")).toHaveTextContent("Ce poste est réservé aux personnes qui répondent Oui à « Permis ».")
  })

  it("back on the schedule, closing the message moves focus to the event's title", async () => {
    await openForm()
    send()
    await waitFor(() => expect(field("reg-charter")).toHaveFocus())
    fireEvent.click(screen.getByRole("button", { name: /Retour|planning/ }))
    const close = await screen.findByRole("button", { name: "Fermer le message d'erreur" })
    act(() => close.focus())
    fireEvent.click(close)
    expect(screen.queryByRole("alert")).toBeNull()
    expect(screen.getByRole("heading", { level: 1, name: "Fête" })).toHaveFocus()
    // Back in the form, the box no longer points at the closed message.
    fireEvent.click(document.querySelector("[data-continue]")!)
    await waitFor(() => expect(field("reg-charter")).not.toBeNull())
    expect(field("reg-charter")).not.toHaveAttribute("aria-describedby")
  })
})

describe("a second refused send", () => {
  it("is announced again with focus already on the field: the message is a new element", async () => {
    await openForm({ requirePhone: true })
    accept()
    fill({ ...contact, "reg-phone": " " })
    send()
    await waitFor(() => expect(field("reg-phone")).toHaveFocus())
    const first = document.getElementById("signup-error")!
    send()
    await waitFor(() => expect(document.getElementById("signup-error")).not.toBe(first))
    expect(document.getElementById("signup-error")).toHaveTextContent(first.textContent!)
    expect(field("reg-phone")).toHaveFocus()
  })

  it("for another reason leaves no mark on the field refused before; the chosen answer takes focus", async () => {
    await openForm({
      questions: [question("q1", "yesno")],
      shifts: [shift("Bar", { minAge: 18 }), shift("Navette", { minAge: 16, startTime: "14:00", endTime: "15:00", reservedAnswer: { questionId: "q1", questionLabel: "Permis", answers: ["Oui"] } })],
    })
    accept()
    // 17 years old: too young for Bar only.
    fill({ ...contact, "reg-birthdate": "2013-01-01" })
    fireEvent.click(field("q-q1-1"))
    send()
    await waitFor(() => expect(field("reg-birthdate")).toHaveFocus())
    fireEvent.click(screen.getByRole("button", { name: /Retour|planning/ }))
    await waitFor(() => expect(document.querySelector('[data-shift-id="Bar"]')).not.toBeNull())
    fireEvent.click(document.querySelector('[data-shift-id="Bar"]')!)
    fireEvent.click(document.querySelector("[data-continue]")!)
    await waitFor(() => expect(field("reg-birthdate")).not.toBeNull())
    send()
    await waitFor(() => expect(field("q-q1-1")).toHaveFocus())
    expect(field("reg-birthdate")).toHaveAttribute("aria-invalid", "false")
    expect(field("reg-birthdate").getAttribute("aria-describedby") ?? "").not.toContain("signup-error")
  })
})

describe("two shifts refused by the server for two questions", () => {
  it("each shift says its own reason", async () => {
    await openForm({ questions: [question("q1", "text"), question("q2", "text")], shifts: [shift("Bar"), shift("Navette", { startTime: "14:00", endTime: "15:00" })] })
    accept()
    fill(contact)
    const body = {
      error: "x", reservedAnswerShiftIds: ["Bar", "Navette"], questionErrors: [{ questionId: "q1", message: "x" }, { questionId: "q2", message: "x" }],
      refusal: { code: "conditions", conditions: [{ question: "Âge", answers: ["Oui"] }, { question: "Permis", answers: ["Oui"] }] },
    }
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 403, json: async () => body })))
    send()
    await waitFor(() => expect(document.getElementById("signup-failure")).toHaveFocus())
    fireEvent.click(screen.getByRole("button", { name: "Revenir au planning" }))
    const said = (question: string) => screen.queryAllByText(new RegExp(`répondent Oui à « ${question} »`)).length
    await waitFor(() => expect(said("Permis")).toBeGreaterThan(0))
    expect(said("Âge")).toBe(said("Permis"))
  })
})

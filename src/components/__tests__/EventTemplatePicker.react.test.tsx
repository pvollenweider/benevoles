/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react"

const push = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }))

import EventForm from "../admin/EventForm"
import EventTemplatePicker from "../admin/EventTemplatePicker"

// Event templates (#395): blank form by default, a template needs a title and a date.
describe("EventTemplatePicker", () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    push.mockReset()
    vi.stubGlobal("fetch", fetchMock)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  const setup = () => render(<EventTemplatePicker><p>formulaire vierge</p></EventTemplatePicker>)

  it("shows the blank form until a template is picked, then the template's details", () => {
    setup()
    expect(screen.getByRole("radio", { name: /Page blanche/ })).toBeChecked()
    expect(screen.getByText("formulaire vierge")).toBeInTheDocument()

    // A real click or arrow key focuses the radio; jsdom's fireEvent doesn't.
    screen.getByRole("radio", { name: /^Buvette/ }).focus()
    fireEvent.click(screen.getByRole("radio", { name: /^Buvette/ }))
    expect(screen.queryByText("formulaire vierge")).toBeNull()
    expect(screen.getByRole("heading", { name: "Buvette", level: 2 })).toBeInTheDocument()
    // Focus stays on the radio so arrow keys still browse the templates.
    expect(screen.getByRole("radio", { name: /^Buvette/ })).toHaveFocus()
    expect(screen.getByText("Modèle Buvette sélectionné.")).toBeInTheDocument()
    expect(screen.getByLabelText("Titre")).toHaveValue("Buvette")
    expect(screen.getByText("Bar").closest("li")).toHaveTextContent("Bar : 4 créneaux, 12 places")
    expect(screen.getByRole("button", { name: "Créer le brouillon (10 créneaux)" })).toBeInTheDocument()
  })

  it("keeps a title the organizer typed when switching templates", () => {
    setup()
    fireEvent.click(screen.getByRole("radio", { name: /^Buvette/ }))
    fireEvent.change(screen.getByLabelText("Titre"), { target: { value: "Ma fête" } })
    fireEvent.click(screen.getByRole("radio", { name: /Fête de village/ }))
    expect(screen.getByLabelText("Titre")).toHaveValue("Ma fête")
    expect(screen.getByLabelText("Premier jour (obligatoire)")).toBeInTheDocument()
  })

  it("requires the date, then creates the draft and goes to its shifts", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: "evt-9", shiftCount: 10 }) })
    setup()
    fireEvent.click(screen.getByRole("radio", { name: /^Buvette/ }))
    fireEvent.click(screen.getByRole("button", { name: /Créer le brouillon/ }))
    expect(screen.getByRole("alert")).toHaveTextContent("Champ obligatoire manquant : date.")
    expect(screen.getByLabelText("Date (obligatoire)")).toHaveFocus()
    expect(screen.getByLabelText("Date (obligatoire)")).toHaveAccessibleDescription(/Champ obligatoire manquant : date\./)
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText("Date (obligatoire)"), { target: { value: "2026-08-01" } })
    fireEvent.click(screen.getByRole("button", { name: /Créer le brouillon/ }))
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/events/evt-9/shifts?wizard=1"))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ templateId: "buvette", title: "Buvette", startDate: "2026-08-01" })
  })

  it("shows the server's error", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "Modèle inconnu." }) })
    setup()
    fireEvent.click(screen.getByRole("radio", { name: /Manifestation sportive/ }))
    fireEvent.change(screen.getByLabelText("Date (obligatoire)"), { target: { value: "2026-08-01" } })
    fireEvent.click(screen.getByRole("button", { name: /Créer le brouillon/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Modèle inconnu.")
    expect(push).not.toHaveBeenCalled()
  })

  // Regular activities (#866): a rhythm per permanence, the count once a start date is chosen.
  it("describes a recurring template by its rhythm and counts its shifts from the start date", () => {
    setup()
    expect(screen.queryByRole("radio", { name: /^Permanence d'accueil/ })).toBeNull()
    fireEvent.click(screen.getByRole("radio", { name: /^Permanences régulières/ }))
    fireEvent.click(screen.getByRole("radio", { name: /^Permanence d'accueil/ }))
    expect(screen.getByText("Accueil : chaque lundi, mercredi et vendredi, de 14:00 à 17:00, 2 personnes")).toBeInTheDocument()
    expect(screen.getByText(/Un an à partir de cette date/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Créer le brouillon" })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Premier jour/), { target: { value: "2026-09-07" } })
    expect(screen.getByRole("button", { name: "Créer le brouillon (156 créneaux)" })).toBeInTheDocument()
  })

  // One-off event or regular activity (#1918): what is proposed, nothing else.
  it("starts on a one-off event, with its templates and no window", () => {
    setup()
    expect(screen.getByRole("radio", { name: /^Événement ponctuel/ })).toBeChecked()
    expect(screen.queryByRole("checkbox", { name: "Ouvrir les créneaux au fil des semaines" })).toBeNull()
    expect(screen.getByRole("radio", { name: /^Buvette/ })).toBeInTheDocument()
  })

  it("proposes a 6-week window for a regular activity and creates the template with it", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: "evt-9", shiftCount: 156 }) })
    setup()
    fireEvent.click(screen.getByRole("radio", { name: /^Buvette/ }))
    fireEvent.click(screen.getByRole("radio", { name: /^Permanences régulières/ }))
    // The one-off template is no longer listed: back to the blank form.
    expect(screen.getByRole("radio", { name: /Page blanche/ })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Ouvrir les créneaux au fil des semaines" })).toBeChecked()
    expect(screen.getByText("Modèles de permanences régulières et réglage proposé affichés, page blanche sélectionnée.")).toBeInTheDocument()
    expect(screen.getByLabelText("Semaines à l'avance")).toHaveValue("6")

    fireEvent.click(screen.getByRole("radio", { name: /^Repair café/ }))
    fireEvent.change(screen.getByLabelText(/Premier jour/), { target: { value: "2026-09-07" } })
    fireEvent.change(screen.getByLabelText("Semaines à l'avance"), { target: { value: "0" } })
    fireEvent.click(screen.getByRole("button", { name: /Créer le brouillon/ }))
    expect(screen.getByLabelText("Semaines à l'avance")).toHaveFocus()
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText("Semaines à l'avance"), { target: { value: "8" } })
    fireEvent.click(screen.getByRole("button", { name: /Créer le brouillon/ }))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ templateId: "repair", openWeeksAhead: 8 })
  })

  it("sends the window with the blank form too, and none once unticked or back to a one-off event", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: "evt-9" }) })
    render(<EventTemplatePicker><EventForm createdHref="/admin/events/{id}/shifts?wizard=1" /></EventTemplatePicker>)
    const sent = async (n: number) => {
      fireEvent.submit(screen.getByLabelText("Titre *").closest("form")!)
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(n))
      return JSON.parse(fetchMock.mock.calls[n - 1][1].body).openWeeksAhead
    }
    fireEvent.change(screen.getByLabelText("Titre *"), { target: { value: "Permanences 2027" } })
    fireEvent.click(screen.getByRole("radio", { name: /^Permanences régulières/ }))
    // What was already typed stays.
    expect(screen.getByLabelText("Titre *")).toHaveValue("Permanences 2027")
    expect(await sent(1)).toBe(6)
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole("checkbox", { name: "Ouvrir les créneaux au fil des semaines" }))
    expect(await sent(2)).toBeNull()
    await waitFor(() => expect(push).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByRole("radio", { name: /^Événement ponctuel/ }))
    expect(await sent(3)).toBeNull()
  })
})

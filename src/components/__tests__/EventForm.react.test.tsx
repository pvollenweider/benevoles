/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup, act, within, waitFor } from "@testing-library/react"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
// announce()'s own two-step (empty, then the text on the next frame) is tested on its own; here we
// only care how many times EventForm asks for an announcement, and with what text.
const announceMock = vi.hoisted(() => vi.fn((set: (t: string) => void, text: string) => set(text)))
vi.mock("@/lib/announce", () => ({ announce: announceMock }))

import EventForm from "../admin/EventForm"

// Autosave status of the event edit form (#616): announced once per save per D11, a failure stays
// in an alert until the next success, and « Réessayer » resends.

const initialData = { id: "evt-1", title: "Festival", publicStatus: "draft" as const }

function renderForm() {
  return render(<EventForm initialData={initialData} />)
}

const titleField = () => screen.getByLabelText("Titre *")

function editTitle(value: string) {
  fireEvent.change(titleField(), { target: { value } })
}

async function debounce() {
  await act(async () => { await vi.advanceTimersByTimeAsync(800) })
}

// CoordinatesField also mounts a (normally empty) role="alert"; scope to the save failure's own.
const saveAlert = () => screen.getAllByRole("alert").find((el) => el.textContent?.includes("enregistrées"))


describe("EventForm of an activity (#2049)", () => {
  afterEach(cleanup)

  it("does not show the settings only volunteering has", () => {
    const names = ["Mots entre équipes", "Appels aux remplaçants"]
    const { unmount } = renderForm()
    for (const name of names) expect(screen.getByRole("checkbox", { name })).toBeInTheDocument()
    unmount()
    render(<EventForm initialData={initialData} volunteering={false} />)
    for (const name of names) expect(screen.queryByRole("checkbox", { name })).toBeNull()
  })
})

describe("EventForm autosave status (#616)", () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    announceMock.mockClear()
  })

  it("announces the first save, once, after the debounce", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ publicStatus: "draft" }) })
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()

    expect(fetchMock).toHaveBeenCalledWith("/api/admin/events/evt-1", expect.objectContaining({ method: "PATCH" }))
    expect(announceMock).toHaveBeenCalledTimes(1)
    expect(announceMock).toHaveBeenCalledWith(expect.any(Function), "Modifications enregistrées.")
    expect(screen.getByText("Modifications enregistrées à", { exact: false })).toBeInTheDocument()
  })

  it("never sends a second PATCH while one is running: the change waits and goes once the first ends (#1821)", async () => {
    vi.useFakeTimers()
    let release: (() => void) | null = null
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ ok: true, json: async () => ({ publicStatus: "draft" }) }) }))
      .mockResolvedValue({ ok: true, json: async () => ({ publicStatus: "draft" }) })
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Typed while the first save is still on its way.
    editTitle("Festival 2026, encore")
    await debounce()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await act(async () => { release!(); await vi.advanceTimersByTimeAsync(0) })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).title).toBe("Festival 2026, encore")
  })

  it("does not re-announce a later, successful save, only the visible time updates", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ publicStatus: "draft" }) })
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()
    expect(announceMock).toHaveBeenCalledTimes(1)

    editTitle("Festival 2026, encore")
    await debounce()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(announceMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText("Modifications enregistrées à", { exact: false })).toBeInTheDocument()
  })

  it("a server failure shows an alert that stays, with no timer clearing it", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()

    expect(saveAlert()).toHaveTextContent("Les modifications n'ont pas été enregistrées.")
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument()
    expect(announceMock).not.toHaveBeenCalled()

    await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
    expect(saveAlert()).toHaveTextContent("Les modifications n'ont pas été enregistrées.")
  })

  it("a refused value shows the server's sentence, without « Réessayer », until the next save goes through (#1560)", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "La date de fin ne peut pas précéder la date de début." }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ publicStatus: "draft" }) })
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()

    // The shared `saveAlert` finder looks for « enregistrées », which this sentence does not hold.
    const refusal = () => screen.getAllByRole("alert").find((el) => el.textContent?.includes("date de fin"))
    expect(refusal()).toHaveTextContent("La date de fin ne peut pas précéder la date de début. Les modifications ne sont pas enregistrées tant que cette valeur n'est pas corrigée.")
    expect(refusal()).not.toHaveTextContent("Les modifications n'ont pas été enregistrées.")
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument()
    expect(screen.getByText("Modifications non enregistrées.")).toBeInTheDocument()

    editTitle("Festival 2026, corrigé")
    await debounce()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(refusal()).toBeUndefined()
  })

  it("moves the focus to the status line when « Réessayer » goes away under it", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "La date de fin ne peut pas précéder la date de début." }) })
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()
    const retry = screen.getByRole("button", { name: "Réessayer" })
    retry.focus()
    await act(async () => { fireEvent.click(retry) })
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })

    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument()
    expect(screen.getByText("Modifications non enregistrées.")).toHaveFocus()
  })

  it("a 400 without a sentence keeps the general text and « Réessayer »", async () => {
    vi.useFakeTimers()
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({}) }))
    renderForm()

    editTitle("Festival 2026")
    await debounce()

    expect(saveAlert()).toHaveTextContent("Les modifications n'ont pas été enregistrées.")
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument()
  })

  it("a network error gives the network text", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"))
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()

    expect(saveAlert()).toHaveTextContent("Connexion impossible : les modifications n'ont pas été enregistrées.")
  })

  it("« Réessayer » resends; success clears the alert and announces", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ publicStatus: "draft" }) })
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()
    expect(saveAlert()).toHaveTextContent("Les modifications n'ont pas été enregistrées.")
    expect(announceMock).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Réessayer" }))
      await vi.runAllTimersAsync()
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(saveAlert()).toBeUndefined()
    expect(announceMock).toHaveBeenCalledTimes(1)
    expect(announceMock).toHaveBeenCalledWith(expect.any(Function), "Modifications enregistrées.")
  })

  it("renders no bg-green-500 / bg-red-500 element and no invisible « Sauvegarde… » text", () => {
    const { container } = renderForm()
    expect(container.querySelector(".bg-green-500")).toBeNull()
    expect(container.querySelector(".bg-red-500")).toBeNull()
    expect(screen.queryByText("Sauvegarde…")).toBeNull()
  })

  it("the Réessayer button is aria-disabled while a retry is in flight", async () => {
    vi.useFakeTimers()
    let resolveSecond!: (v: unknown) => void
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      .mockReturnValueOnce(new Promise((r) => { resolveSecond = r }))
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    editTitle("Festival 2026")
    await debounce()

    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }))
    expect(screen.getByRole("button", { name: "Réessayer" })).toHaveAttribute("aria-disabled", "true")

    await act(async () => { resolveSecond({ ok: true, json: async () => ({ publicStatus: "draft" }) }) })
  })
})

// Every field of the form has a label (axe « label » found three textareas without one, #616).
describe("EventForm labels", () => {
  it("names the message textareas and the show fields", () => {
    render(<EventForm initialData={{ ...initialData, startDate: "2031-06-01", endDate: "2031-06-02" }} />)
    expect(screen.getByLabelText("Instructions publiques")).toBeInstanceOf(HTMLTextAreaElement)
    expect(screen.getByLabelText("Message de confirmation")).toHaveAccessibleDescription(/Supporte le \*\*gras\*\*/)
    expect(screen.getByLabelText(/^Message de rappel/)).toBeInstanceOf(HTMLTextAreaElement)
    fireEvent.click(screen.getByRole("button", { name: "+ Ajouter" }))
    for (const name of ["Nom du spectacle", "Date", "Début", "Fin"]) expect(screen.getByLabelText(name)).toBeInTheDocument()
  })
})

// Event-level automatic reminders (Event.remindersEnabled): a box in the edit form, autosaved.
describe("EventForm automatic reminders box", () => {
  // The labels test above leaves its form mounted (no cleanup there).
  beforeEach(() => cleanup())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    announceMock.mockClear()
  })

  it("is checked by default, inside the #event-reminders anchor, and describes the organization settings", () => {
    const { container } = renderForm()
    const box = screen.getByRole("checkbox", { name: "Rappels automatiques" })
    expect(box).toBeChecked()
    expect(container.querySelector("#event-reminders")).toContainElement(box)
    expect(box).toHaveAccessibleDescription("Les bénévoles reçoivent les rappels J-2, J-1 et du jour avant leurs créneaux. Les rappels désactivés dans « Paramètres des emails » ne partent pas.")
  })

  it("takes focus when the page is opened on #event-reminders (the review's « Modifier » link)", () => {
    window.history.replaceState(null, "", "/admin/events/evt-1/edit#event-reminders")
    try {
      renderForm()
      expect(screen.getByRole("checkbox", { name: "Rappels automatiques" })).toHaveFocus()
    } finally {
      window.history.replaceState(null, "", "/")
    }
  })

  it("does not take focus without the anchor", () => {
    renderForm()
    expect(screen.getByRole("checkbox", { name: "Rappels automatiques" })).not.toHaveFocus()
  })

  it("reflects a stored false", () => {
    render(<EventForm initialData={{ ...initialData, remindersEnabled: false }} />)
    expect(screen.getByRole("checkbox", { name: "Rappels automatiques" })).not.toBeChecked()
  })

  it("unchecking it autosaves remindersEnabled: false", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ publicStatus: "draft" }) })
    vi.stubGlobal("fetch", fetchMock)
    renderForm()

    fireEvent.click(screen.getByRole("checkbox", { name: "Rappels automatiques" }))
    await debounce()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ remindersEnabled: false })
    expect(announceMock).toHaveBeenCalledWith(expect.any(Function), "Modifications enregistrées.")
  })

  it("is not shown in create mode (new events always start with reminders on)", () => {
    render(<EventForm />)
    expect(screen.queryByRole("checkbox", { name: "Rappels automatiques" })).toBeNull()
  })
})

describe("EventForm: dates refused by the days-off rule (#1171, lot 2)", () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); announceMock.mockClear() })

  it("goes back to the saved dates, lists who, and keeps the alert until the dates are typed again", async () => {
    vi.useFakeTimers()
    const refusal = { error: "Dates non enregistrées : avec ces dates, le programme de Sami Martin ne respecterait plus la règle des jours sans mission de cet événement. Les dates précédentes sont gardées.", code: "workload", workload: ["Sami Martin : Du jeudi 3 juillet au mercredi 9 juillet : seulement 1 jour sans mission."] }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 409, json: async () => refusal })
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ publicStatus: "draft" }) })
    vi.stubGlobal("fetch", fetchMock)
    render(<EventForm initialData={{ ...initialData, startDate: "2031-07-03", endDate: "2031-07-08" }} />)

    const end = screen.getByLabelText(/Date fin/)
    fireEvent.change(end, { target: { value: "2031-07-09" } })
    await debounce()
    expect(end).toHaveValue("2031-07-08")
    const alert = screen.getAllByRole("alert").find((el) => el.textContent?.includes("Dates non enregistrées"))!
    expect(alert).toHaveTextContent("Sami Martin : Du jeudi 3 juillet")
    expect(end).toHaveAccessibleDescription(/Dates non enregistrées/)
    expect(screen.getByRole("link", { name: "Voir la protection des pauses et de la charge" })).toHaveAttribute("href", "#protection-charge")
    // The status is not touched (that 409 is a publication refusal's).
    expect(screen.queryByText(/Le statut a été remis/)).toBeNull()

    // Going back to the saved dates is not an edit: nothing is saved nor announced as saved.
    await debounce()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(announceMock).not.toHaveBeenCalledWith(expect.any(Function), "Modifications enregistrées.")
    expect(screen.queryByText("Modifications enregistrées à", { exact: false })).toBeNull()
    // A later edit of another field saves, and the alert stays until the dates are typed again.
    editTitle("Festival 2031")
    await debounce()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ endDate: "2031-07-08" })
    expect(screen.getAllByRole("alert").some((el) => el.textContent?.includes("Dates non enregistrées"))).toBe(true)
    fireEvent.change(end, { target: { value: "2031-07-07" } })
    expect(screen.getAllByRole("alert").some((el) => el.textContent?.includes("Dates non enregistrées"))).toBe(false)
  })
})

describe("EventForm: dates refused because shifts would fall outside them (#1786)", () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); announceMock.mockClear() })

  it("goes back to the saved dates and says which days, without the workload link nor touching the status", async () => {
    vi.useFakeTimers()
    const refusal = { error: "Des créneaux tombent en dehors des nouvelles dates (08.07.2031) : déplacez-les ou annulez-les d'abord.", code: "shifts_outside_dates" }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => refusal }))
    render(<EventForm initialData={{ ...initialData, startDate: "2031-07-03", endDate: "2031-07-08" }} />)

    const end = screen.getByLabelText(/Date fin/)
    fireEvent.change(end, { target: { value: "2031-07-07" } })
    await debounce()
    expect(end).toHaveValue("2031-07-08")
    expect(end).toHaveAccessibleDescription(/en dehors des nouvelles dates \(08\.07\.2031\)/)
    expect(screen.queryByRole("link", { name: "Voir la protection des pauses et de la charge" })).toBeNull()
    expect(screen.queryByText(/Le statut a été remis/)).toBeNull()
  })
})

// « Créneaux qui se chevauchent » (#1467): a state line, one button, a confirmation before turning
// it on, an amber note while on, and no dialog to turn it off.
describe("EventForm — overlapping shifts control (#1467)", () => {
  beforeEach(() => cleanup())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    announceMock.mockClear()
  })

  const renderOverlaps = (overlapsAllowed = false) =>
    render(<EventForm initialData={{ ...initialData, overlapsAllowed }} />)

  it("shows the state line, the help sentence and the one button, off by default", () => {
    renderOverlaps()
    expect(screen.getByText("Chevauchements : non autorisés")).toBeInTheDocument()
    const button = screen.getByRole("button", { name: "Autoriser les chevauchements…" })
    expect(button).toHaveAttribute("aria-describedby", "event-overlaps-help")
    expect(screen.queryByText("Les inscriptions existantes qui se chevauchent sont conservées.")).toBeNull()
    expect(screen.queryByText(/Attention :/)).toBeNull()
  })

  it("asks before turning it on; cancel leaves it off and returns the focus to the button", async () => {
    renderOverlaps()
    const button = screen.getByRole("button", { name: "Autoriser les chevauchements…" })
    fireEvent.click(button)
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByRole("heading", { name: "Autoriser les créneaux qui se chevauchent ?" })).toBeInTheDocument()
    const cancel = within(dialog).getByRole("button", { name: "Annuler" })
    expect(cancel).toHaveFocus()
    expect(dialog).toHaveTextContent("Plus aucune inscription ne sera refusée parce que deux créneaux se chevauchent")
    fireEvent.click(cancel)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByText("Chevauchements : non autorisés")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("button", { name: "Autoriser les chevauchements…" })).toHaveFocus())
  })

  it("confirm turns it on, shows the amber note it is described by, then off without a dialog", async () => {
    renderOverlaps()
    fireEvent.click(screen.getByRole("button", { name: "Autoriser les chevauchements…" }))
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Autoriser" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByText("Chevauchements : autorisés")).toBeInTheDocument()
    const button = screen.getByRole("button", { name: "Ne plus autoriser les chevauchements" })
    expect(button).toHaveAttribute("aria-describedby", "event-overlaps-help event-overlaps-note")
    const note = document.getElementById("event-overlaps-note")!
    expect(note).toHaveTextContent("Attention : Les chevauchements ne sont plus vérifiés pour cet événement.")
    expect(note).toHaveClass("bg-amber-50", "border-amber-300", "text-amber-900")
    expect(screen.queryByText("Les inscriptions existantes qui se chevauchent sont conservées.")).toBeNull()

    fireEvent.click(button)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByText("Chevauchements : non autorisés")).toBeInTheDocument()
    expect(screen.getByText("Les inscriptions existantes qui se chevauchent sont conservées.")).toBeInTheDocument()
    expect(announceMock).toHaveBeenCalledWith(expect.any(Function), "Chevauchements : non autorisés.")
  })

  it("takes the focus from the poste settings' link", () => {
    window.history.replaceState(null, "", "/admin/events/evt-1/edit#event-overlaps")
    try {
      renderOverlaps()
      expect(screen.getByRole("button", { name: "Autoriser les chevauchements…" })).toHaveFocus()
    } finally {
      window.history.replaceState(null, "", "/")
    }
  })
})

// #1933: « la veille » chosen as the series default on an event that sends no reminder the day before.
describe("EventForm — series default without an eve reminder", () => {
  afterEach(() => cleanup())

  it("warns in its own paragraph, described and voiced, only for « la veille »", () => {
    render(<EventForm initialData={{ ...initialData, remindersEnabled: true }} hasRepeatedShifts seriesEveGap="rules" />)
    const select = screen.getByLabelText("Rappels des dates d'une série")
    expect(document.getElementById("event-series-reminders-warning")).toBeNull()
    fireEvent.change(select, { target: { value: "eve" } })
    const warning = document.getElementById("event-series-reminders-warning")
    expect(warning).toHaveTextContent(/^Attention : pour les inscriptions à une série, aucun rappel ne sera envoyé/)
    expect(select.getAttribute("aria-describedby")).toContain("event-series-reminders-warning")
    expect(screen.getAllByRole("status").some((s) => /^Attention : /.test(s.textContent ?? ""))).toBe(true)
    fireEvent.change(select, { target: { value: "none" } })
    expect(document.getElementById("event-series-reminders-warning")).toBeNull()
  })

  it("says nothing when the event does send it", () => {
    render(<EventForm initialData={{ ...initialData, remindersEnabled: true, seriesReminderDefault: "eve" }} hasRepeatedShifts />)
    expect(document.getElementById("event-series-reminders-warning")).toBeNull()
  })
})

// #1924: the alert to the organisers about shifts still below their minimum.
describe("EventForm — alert under the minimum", () => {
  afterEach(() => cleanup())

  it("is off by default, with its scope in the description, and keeps the chosen delay", () => {
    render(<EventForm initialData={initialData} />)
    const select = screen.getByLabelText("Alerte sous le minimum") as HTMLSelectElement
    expect(select.value).toBe("")
    expect([...select.options].map((o) => o.text)).toEqual(["Aucune alerte", "La veille", "2 jours avant", "3 jours avant"])
    expect(select).toHaveAccessibleDescription(/Les bénévoles ne reçoivent rien/)
    fireEvent.change(select, { target: { value: "2" } })
    expect(select.value).toBe("2")
  })

  it("shows the saved delay, and is not part of the creation form", () => {
    render(<EventForm initialData={{ ...initialData, minimumAlertDays: 3 }} />)
    expect((screen.getByLabelText("Alerte sous le minimum") as HTMLSelectElement).value).toBe("3")
    cleanup()
    render(<EventForm />)
    expect(screen.queryByLabelText("Alerte sous le minimum")).toBeNull()
  })
})

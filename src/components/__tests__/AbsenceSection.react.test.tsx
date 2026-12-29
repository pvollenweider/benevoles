/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, waitFor, cleanup, within, act } from "@/i18n/testing-render"

import OrgPersonalPage from "@/components/public/OrgPersonalPage"
import type { OrgPageData, OrgPageRegistration } from "@/lib/org-personal-page"

// « Tes absences » on the organisation-wide personal page (#1923, lot 5b).

const reg = (id: string, date: string, title: string, over: Partial<OrgPageRegistration> = {}): OrgPageRegistration => ({
  id,
  status: "active",
  outsideVolunteering: false,
  statusLabel: "Confirmé",
  statusClass: "bg-green-100 text-green-700",
  waitingPosition: null,
  waitingExpiresAt: null,
  selfCancel: { allowed: true, deadline: null },
  shift: { id: `s-${id}`, roleName: "Caisse", label: "Caisse", date: `${date}T00:00:00.000Z`, startTime: "17:00", endTime: "20:00" },
  event: { id: `e-${id}`, title, slug: "epicerie", publicStatus: "published" },
  ...over,
})

const base: OrgPageData = {
  volunteer: { firstName: "Marie", lastName: "Dubois", email: "marie.dubois@example.ch" },
  organization: { name: "Épicerie solidaire", slug: "epicerie" },
  timeZone: "Europe/Zurich",
  nextId: "r1",
  registrations: [
    reg("r1", "2031-03-04", "Épicerie"),
    reg("r2", "2031-03-11", "Épicerie"),
    reg("r3", "2031-03-14", "Bar du vendredi", { selfCancel: { allowed: false, reason: "deadline" } }),
    reg("r4", "2031-04-22", "Épicerie"),
  ],
  orgHomeUrl: "https://epicerie.example",
  contactEmail: "contact@example.ch",
  scopeSentence: "Ce lien personnel permet de voir, modifier et annuler toutes tes inscriptions auprès de Épicerie solidaire.",
  calendarFeed: null,
  absences: [],
  hasSeries: true,
  today: "2031-03-01",
}

const json = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

function stubFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)))
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

const section = () => screen.getByRole("region", { name: "Tes absences" })
const openForm = () => fireEvent.click(screen.getByRole("button", { name: "Indiquer une absence" }))
const setDates = (from: string, until: string) => {
  fireEvent.change(screen.getByLabelText("Du"), { target: { value: from } })
  fireEvent.change(screen.getByLabelText("Au"), { target: { value: until } })
}

describe("AbsenceSection on the organisation page", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it("is a section of its own with the intro and one button, after the list", () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    expect(within(section()).getByRole("heading", { level: 2, name: "Tes absences" })).toBeInTheDocument()
    expect(within(section()).getByText(/tes inscriptions de cette période sont annulées en une fois/)).toBeInTheDocument()
    const list = screen.getByRole("heading", { name: "Tous tes créneaux à venir" })
    expect(list.compareDocumentPosition(section()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("opens the form on the first field, with labels, limits and the hint", async () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    const from = screen.getByLabelText("Du")
    await waitFor(() => expect(from).toHaveFocus())
    expect(from).toHaveAttribute("type", "date")
    expect(from).toHaveAttribute("min", "2031-03-01")
    expect(from).toHaveAttribute("aria-describedby", "org-absence-hint")
    expect(screen.getByText("Jours compris. Aucun motif à donner.")).toHaveAttribute("id", "org-absence-hint")
    setDates("2031-03-10", "")
    expect(screen.getByLabelText("Au")).toHaveAttribute("min", "2031-03-10")
    expect(screen.getByLabelText("Au")).toHaveAttribute("max", "2032-03-09")
  })

  it("says what is missing under the field and moves the focus there", async () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    fireEvent.click(screen.getByRole("button", { name: "Voir ce qui sera annulé" }))
    const from = screen.getByLabelText("Du")
    expect(from).toHaveAttribute("aria-invalid", "true")
    expect(from.getAttribute("aria-describedby")).toContain("org-absence-from-error")
    expect(screen.getByText("Erreur : Indique la date de début.")).toBeInTheDocument()
    expect(screen.getByText("Erreur : Indique la date de fin.")).toBeInTheDocument()
    await waitFor(() => expect(from).toHaveFocus())
    setDates("2031-03-20", "2031-03-10")
    fireEvent.click(screen.getByRole("button", { name: "Voir ce qui sera annulé" }))
    expect(screen.getByText("Erreur : La date de fin doit être le même jour que la date de début ou après.")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText("Au")).toHaveFocus())
  })

  it("previews the dates that go and the one that stays, focused on its heading", async () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    setDates("2031-03-10", "2031-04-15")
    fireEvent.click(screen.getByRole("button", { name: "Voir ce qui sera annulé" }))
    const title = screen.getByRole("heading", { level: 3, name: "Inscriptions qui seront annulées (1)" })
    await waitFor(() => expect(title).toHaveFocus())
    // The date on its line, then the rest; a confirmed place says no state (critique F3).
    const items = within(screen.getByRole("list", { name: "Inscriptions qui seront annulées (1)" })).getAllByRole("listitem")
    expect(items).toHaveLength(1)
    expect(within(items[0]).getByText("Mardi 11 mars 2031")).toHaveClass("font-semibold")
    expect(items[0]).toHaveTextContent(/de 17h à 20h.*Épicerie.*Caisse/)
    expect(items[0]).not.toHaveTextContent(/confirmé/)
    expect(within(section()).getByRole("heading", { level: 4, name: "Restent : délai d'annulation passé" })).toBeInTheDocument()
    expect(within(section()).getByText("Vendredi 14 mars 2031")).toBeInTheDocument()
    expect(within(section()).queryByText(/Mardi 4 mars|22 avril/)).toBeNull()
  })

  it("confirms, removes the cancelled cards, says what the server did and keeps the absence listed", async () => {
    const fetchMock = stubFetch(() => json({
      absence: { id: "a1", fromDay: "2031-03-10", untilDay: "2031-04-15", createdByType: "volunteer" },
      cancelledIds: ["r2"],
      kept: [{ registrationId: "r3", day: "2031-03-14", eventTitle: "Bar du vendredi" }],
    }))
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    setDates("2031-03-10", "2031-04-15")
    fireEvent.click(screen.getByRole("button", { name: "Voir ce qui sera annulé" }))
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'absence" }))
    await waitFor(() => expect(within(section()).getByText(/Absence notée du lundi 10 mars au mardi 15 avril\. 1 date annulée : un message prévient Épicerie solidaire\. 1 date reste/)).toBeInTheDocument())
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/public/mes-inscriptions/tok/absences")
    expect(init?.method).toBe("POST")
    expect(JSON.parse(String(init?.body))).toEqual({ fromDay: "2031-03-10", untilDay: "2031-04-15" })
    expect(document.getElementById("org-registration-r2")).toBeNull()
    expect(document.getElementById("org-registration-r3")).not.toBeNull()
    await waitFor(() => expect(document.getElementById("org-absence-result")).toHaveFocus())
    expect(within(section()).getByText("Du lundi 10 mars au mardi 15 avril")).toBeInTheDocument()
    expect(within(section()).getByRole("link", { name: "contact@example.ch" })).toBeInTheDocument()
    // Said once, by the focus on the result: no live region repeats it.
    expect(document.getElementById("org-status")).toHaveTextContent("")
  })

  it("goes back to the dates with the server's reason when it refuses", async () => {
    stubFetch(() => json({ error: "Une absence couvre déjà une partie de ces dates : modifie-la plutôt.", code: "overlap" }, 422))
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    setDates("2031-03-10", "2031-03-12")
    fireEvent.click(screen.getByRole("button", { name: "Voir ce qui sera annulé" }))
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'absence" }))
    await waitFor(() => expect(screen.getByText("Erreur : Une absence couvre déjà une partie de ces dates : modifie-la plutôt.")).toBeInTheDocument())
    expect(screen.getByLabelText("Du").getAttribute("aria-describedby")).toContain("org-absence-form-error")
    expect(document.getElementById("org-registration-r2")).not.toBeNull()
  })

  it("ends a started absence after a confirmation focused on « Non, garder »", async () => {
    const fetchMock = stubFetch(() => json({ success: true }))
    const data = { ...base, absences: [{ id: "a1", fromDay: "2031-02-20", untilDay: "2031-03-20", createdByType: "volunteer" }] }
    render(<OrgPersonalPage token="tok" data={data} />)
    expect(within(section()).getByText("En cours, jusqu'au jeudi 20 mars")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /^Terminer l'absence\W+En cours, jusqu'au jeudi 20 mars$/ }))
    const group = screen.getByRole("group", { name: "Terminer cette absence aujourd'hui ?" })
    expect(group).toHaveTextContent("Les dates déjà annulées ne reviennent pas")
    await waitFor(() => expect(within(group).getByRole("button", { name: "Non, garder" })).toHaveFocus())
    fireEvent.click(within(group).getByRole("button", { name: "Terminer l'absence" }))
    await waitFor(() => expect(within(section()).getByText("Absence terminée.")).toBeInTheDocument())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ absenceId: "a1" })
    expect(within(section()).queryByText(/En cours/)).toBeNull()
  })

  it("shows a failed end as an error, not as a success", async () => {
    stubFetch(() => json({ error: "Absence introuvable ou déjà terminée." }, 404))
    const data = { ...base, absences: [{ id: "a1", fromDay: "2031-03-10", untilDay: "2031-03-20", createdByType: "volunteer" }] }
    render(<OrgPersonalPage token="tok" data={data} />)
    fireEvent.click(screen.getByRole("button", { name: /^Supprimer l'absence\W+Du lundi 10 mars/ }))
    fireEvent.click(within(screen.getByRole("group", { name: "Supprimer cette absence ?" })).getByRole("button", { name: "Supprimer l'absence" }))
    const result = await waitFor(() => within(section()).getByText("Erreur : Absence introuvable ou déjà terminée."))
    expect(result.parentElement).toHaveClass("bg-red-50")
    await waitFor(() => expect(document.getElementById("org-absence-result")).toHaveFocus())
    expect(within(section()).getByText("Du lundi 10 mars au jeudi 20 mars")).toBeInTheDocument()
  })

  it("only lets a started absence move its end", async () => {
    const data = { ...base, absences: [{ id: "a1", fromDay: "2031-02-20", untilDay: "2031-03-20", createdByType: "admin" }] }
    render(<OrgPersonalPage token="tok" data={data} />)
    expect(within(section()).getByText("Enregistrée par Épicerie solidaire.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /Changer les dates/ }))
    expect(screen.getByLabelText("Du")).toHaveAttribute("readonly")
    expect(screen.getByText("L'absence a commencé : seule la fin peut changer.")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText("Au")).toHaveFocus())
  })

  // Second design pass: a way in from the list, and the length said once the dates settle.
  it("leads from the list to the absences heading, without opening the form", () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("link", { name: "Indiquer une absence" }))
    expect(screen.getByRole("heading", { level: 2, name: "Tes absences" })).toHaveFocus()
    expect(screen.queryByLabelText("Du")).toBeNull()
  })

  it("sums up the dates in a status line once they settle, with a warning past two months", async () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    setDates("2031-03-10", "2031-03-31")
    const status = within(section()).getAllByRole("status")[1]
    await waitFor(() => expect(status).toHaveTextContent("22 jours, du lundi 10 mars au lundi 31 mars."), { timeout: 2000 })
    setDates("2031-03-10", "2032-03-01")
    await waitFor(() => expect(status).toHaveTextContent(/Plus de deux mois\s:\svérifie l'année\./), { timeout: 2000 })
  })
})

describe("AbsenceSection: what is said, and one request at a time", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  const started = { id: "a1", fromDay: "2031-02-20", untilDay: "2031-03-20", createdByType: "volunteer" }
  const later = { id: "a2", fromDay: "2031-04-10", untilDay: "2031-04-20", createdByType: "volunteer" }
  const statusOf = () => within(section()).getAllByRole("status")[0]
  const see = () => fireEvent.click(screen.getByRole("button", { name: "Voir ce qui sera annulé" }))
  const renewButton = () => screen.getByRole("button", { name: /Renouvel/ })
  /** An answer the test gives when it wants. */
  function held() {
    let give!: (answer: unknown) => void
    const promise = new Promise((r) => { give = r })
    return { promise, give: (answer: unknown) => act(async () => give(answer)) }
  }

  it("puts the overlap of a started absence under « Au », the only date that can change, and says it", async () => {
    render(<OrgPersonalPage token="tok" data={{ ...base, absences: [started, later] }} />)
    fireEvent.click(screen.getAllByRole("button", { name: /Changer les dates/ })[0])
    const until = screen.getByLabelText("Au")
    await waitFor(() => expect(until).toHaveFocus())
    fireEvent.change(until, { target: { value: "2031-04-12" } })
    see()
    const message = "Erreur : Une absence couvre déjà une partie de ces dates : modifie-la plutôt."
    expect(until).toHaveAttribute("aria-invalid", "true")
    expect(document.getElementById("org-absence-until-error")).toHaveTextContent(message)
    expect(screen.getByLabelText("Du")).not.toHaveAttribute("aria-invalid")
    // The focus was already there: nothing would read the error.
    await waitFor(() => expect(statusOf()).toHaveTextContent(message))
  })

  it("stays silent when the focus moves to the field: its description says the error", async () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    act(() => screen.getByLabelText("Au").focus())
    see()
    await waitFor(() => expect(screen.getByLabelText("Du")).toHaveFocus())
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(statusOf()).toHaveTextContent("")
  })

  it("says the result when the person went elsewhere, and leaves the focus and the other confirmation alone", async () => {
    const answer = held()
    stubFetch(() => answer.promise)
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(document.getElementById("org-withdraw-r4") ?? screen.getAllByRole("button", { name: /^Annuler le créneau Caisse, mardi 22 avril/ })[0])
    const keep = screen.getByRole("button", { name: "Non, garder" })
    openForm()
    setDates("2031-03-10", "2031-03-12")
    see()
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'absence" }))
    act(() => keep.focus())
    await answer.give(json({ absence: { id: "a9", fromDay: "2031-03-10", untilDay: "2031-03-12", createdByType: "volunteer" }, cancelledIds: ["r2"], kept: [] }))
    await waitFor(() => expect(statusOf()).toHaveTextContent(/^Absence notée du lundi 10 mars/))
    expect(document.getElementById("org-registration-r2")).toBeNull()
    expect(keep).toBeInTheDocument()
    expect(keep).toHaveFocus()
  })

  it("neither a renewal nor a withdrawal starts while an absence is being saved", async () => {
    const answer = held()
    const fetchMock = stubFetch(() => answer.promise)
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    setDates("2031-05-10", "2031-05-12")
    see()
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'absence" }))
    expect(renewButton()).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(renewButton())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await answer.give(json({ error: "x" }, 500))
    expect(renewButton()).not.toHaveAttribute("aria-disabled")
  })

  it("no absence is saved while the link is being renewed, and the open form closes with the old link", async () => {
    const answer = held()
    const fetchMock = stubFetch(() => answer.promise)
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    setDates("2031-03-10", "2031-03-12")
    see()
    act(() => renewButton().focus())
    fireEvent.click(renewButton())
    const confirm = screen.getByRole("button", { name: "Confirmer l'absence" })
    expect(confirm).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(confirm)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await answer.give(json({ message: "Lien renouvelé." }))
    expect(screen.queryByRole("button", { name: "Confirmer l'absence" })).toBeNull()
    expect(renewButton()).toHaveFocus()
  })

  it("gives the focus to the section's title when the renewal closes what had it", async () => {
    const answer = held()
    stubFetch(() => answer.promise)
    render(<OrgPersonalPage token="tok" data={{ ...base, absences: [later] }} />)
    fireEvent.click(renewButton())
    fireEvent.click(screen.getByRole("button", { name: "Indiquer une autre absence" }))
    expect(screen.queryByLabelText("Du")).toBeNull()
    await answer.give(json({ error: "x" }, 500))
    fireEvent.click(screen.getByRole("button", { name: "Indiquer une autre absence" }))
    const second = held()
    stubFetch(() => second.promise)
    fireEvent.click(renewButton())
    act(() => screen.getByLabelText("Au").focus())
    await second.give(json({ message: "Lien renouvelé." }))
    expect(screen.getByRole("heading", { level: 2, name: "Tes absences" })).toHaveFocus()
  })

  it("leaves the page where it is when a renewal pressed without focus closes the form", async () => {
    const answer = held()
    stubFetch(() => answer.promise)
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    // Safari does not focus a button pressed with a finger or the mouse.
    act(() => (document.activeElement as HTMLElement).blur())
    fireEvent.click(renewButton())
    await answer.give(json({ message: "Lien renouvelé." }))
    expect(screen.queryByLabelText("Du")).toBeNull()
    expect(document.body).toHaveFocus()
  })

  it("keeps the focus in the section when the renewal removes the button that had it", async () => {
    const answer = held()
    stubFetch(() => answer.promise)
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(renewButton())
    act(() => screen.getByRole("button", { name: "Indiquer une absence" }).focus())
    await answer.give(json({ message: "Lien renouvelé." }))
    expect(screen.getByRole("heading", { level: 2, name: "Tes absences" })).toHaveFocus()
  })

  it("forgets what it said once the next step moves the focus", async () => {
    render(<OrgPersonalPage token="tok" data={{ ...base, absences: [started, later] }} />)
    fireEvent.click(screen.getAllByRole("button", { name: /Changer les dates/ })[0])
    fireEvent.change(screen.getByLabelText("Au"), { target: { value: "2031-04-12" } })
    see()
    await waitFor(() => expect(statusOf()).toHaveTextContent(/^Erreur/))
    fireEvent.change(screen.getByLabelText("Au"), { target: { value: "2031-03-25" } })
    see()
    await waitFor(() => expect(document.getElementById("org-absence-preview-title")).toHaveFocus())
    expect(statusOf()).toHaveTextContent("")
  })

  it("keeps the summary's region rendered while empty, and forgets the last one on reopening", async () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    openForm()
    const summary = () => within(section()).getAllByRole("status")[1]
    expect(summary()).toHaveClass("sr-only")
    setDates("2031-03-10", "2031-03-12")
    await waitFor(() => expect(summary()).toHaveTextContent(/^3 jours/), { timeout: 2000 })
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }))
    openForm()
    expect(summary()).toHaveTextContent("")
  })
})


/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import MemberAbsences from "@/components/admin/members/MemberAbsences"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

afterEach(() => {
  cleanup()
  document.body.innerHTML = ""
  refresh.mockClear()
  vi.unstubAllGlobals()
})

// « Absences » on the member page (#1923, lot 5c).

const today = "2031-03-01"
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }))
const section = () => screen.getByRole("region", { name: "Absences" })
const line = (registrationId: string, day: string, eventTitle: string, status = "active") => ({ registrationId, day, eventTitle, roleName: "Caisse", startTime: "17:00", endTime: "20:00", status })

function setup(absences: { id: string; fromDay: string; untilDay: string; createdByType: string }[] = []) {
  render(<MemberAbsences memberId="vol-1" memberName="Lukas Meier" today={today} initialAbsences={absences} />)
}

function fillDates(from: string, until: string) {
  fireEvent.click(within(section()).getByRole("button", { name: /^Enregistrer une/ }))
  fireEvent.change(within(section()).getByLabelText("Du"), { target: { value: from } })
  fireEvent.change(within(section()).getByLabelText("Au"), { target: { value: until } })
}

describe("MemberAbsences", () => {
  it("says there is none, opens the form on the start date with its limits, and closes back to the opener", async () => {
    setup()
    expect(within(section()).getByText("Aucune absence en cours ou à venir.")).toBeInTheDocument()
    fireEvent.click(within(section()).getByRole("button", { name: "Enregistrer une absence" }))
    const from = within(section()).getByLabelText("Du")
    await waitFor(() => expect(from).toHaveFocus())
    expect(from).toHaveAttribute("min", today)
    fireEvent.change(from, { target: { value: "2031-03-10" } })
    expect(within(section()).getByLabelText("Au")).toHaveAttribute("max", "2032-03-09")
    fireEvent.click(within(section()).getByRole("button", { name: "Fermer" }))
    await waitFor(() => expect(within(section()).getByRole("button", { name: "Enregistrer une absence" })).toHaveFocus())
  })

  it("checks the dates before asking the server, the error under its field", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    setup()
    fillDates("2031-03-20", "2031-03-10")
    fireEvent.click(within(section()).getByRole("button", { name: "Voir ce qui sera annulé" }))
    const until = within(section()).getByLabelText("Au")
    await waitFor(() => expect(until).toHaveFocus())
    expect(until).toHaveAttribute("aria-invalid", "true")
    expect(until).toHaveAccessibleDescription(/Erreur : La date de fin doit être le même jour que la date de début ou après\./)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("previews from the server, then records and says what the server did, focus on the result", async () => {
    const fetchMock = vi.fn((_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body))
      if (body.preview) return json({ range: { fromDay: "2031-03-10", untilDay: "2031-03-31" }, cancel: [line("r2", "2031-03-11", "Épicerie"), line("r3", "2031-03-18", "Épicerie", "waiting")], keep: [line("r1", "2031-03-12", "Bar")] })
      return json({
        absence: { id: "a1", fromDay: "2031-03-10", untilDay: "2031-03-31", createdByType: "admin" },
        cancelled: [line("r2", "2031-03-11", "Épicerie")], kept: [line("r1", "2031-03-12", "Bar")], emailQueued: true,
      })
    })
    vi.stubGlobal("fetch", fetchMock)
    setup()
    fillDates("2031-03-10", "2031-03-31")
    fireEvent.click(within(section()).getByRole("button", { name: "Voir ce qui sera annulé" }))
    const title = await within(section()).findByRole("heading", { level: 3, name: "Inscriptions qui seront annulées (2)" })
    await waitFor(() => expect(title).toHaveFocus())
    const items = within(screen.getByRole("list", { name: "Inscriptions qui seront annulées (2)" })).getAllByRole("listitem")
    expect(items[0]).toHaveTextContent(/^Mardi 11 mars.*de 17h à 20h.*Épicerie.*Caisse$/)
    expect(items[1]).toHaveTextContent(/^Mardi 18 mars.*de 17h à 20h.*Épicerie.*Caisse.*liste d'attente$/)
    expect(within(section()).getByText("Lukas Meier reçoit un email qui le lui dit.")).toBeInTheDocument()
    expect(within(section()).getByRole("heading", { level: 4, name: "Restent : délai d'annulation passé (1)" })).toBeInTheDocument()
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({ fromDay: "2031-03-10", untilDay: "2031-03-31", preview: true })

    fireEvent.click(within(section()).getByRole("button", { name: "Confirmer l'absence" }))
    const result = await waitFor(() => {
      const el = document.getElementById("member-absence-result")
      expect(el).not.toBeNull()
      return el!
    })
    // What the server returned: one cancelled (not the two of the preview), one kept, email queued.
    expect(result).toHaveTextContent("Absence enregistrée du lundi 10 mars au lundi 31 mars. 1 inscription annulée. 1 reste, son délai d'annulation est passé :")
    expect(result).toHaveTextContent("Mercredi 12 mars, de 17h à 20h, Bar, Caisse")
    expect(result).toHaveTextContent("Un email part au membre avec ce détail.")
    await waitFor(() => expect(result).toHaveFocus())
    expect(within(section()).getByText("Du lundi 10 mars au lundi 31 mars")).toBeInTheDocument()
    expect(within(section()).getByText("Enregistrée par l'organisation")).toBeInTheDocument()
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("tells the organiser to warn the member when no email could be queued", async () => {
    vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) => JSON.parse(String(init.body)).preview
      ? json({ range: { fromDay: "2031-03-10", untilDay: "2031-03-10" }, cancel: [], keep: [] })
      : json({ absence: { id: "a1", fromDay: "2031-03-10", untilDay: "2031-03-10", createdByType: "admin" }, cancelled: [], kept: [], emailQueued: false })))
    setup()
    fillDates("2031-03-10", "2031-03-10")
    fireEvent.click(within(section()).getByRole("button", { name: "Voir ce qui sera annulé" }))
    await within(section()).findByRole("heading", { level: 3, name: "Rien à annuler sur ces dates" })
    fireEvent.click(within(section()).getByRole("button", { name: "Confirmer l'absence" }))
    await waitFor(() => expect(document.getElementById("member-absence-result")).toHaveTextContent(
      "Absence enregistrée le lundi 10 mars. Aucune inscription à annuler sur ces dates. Aucun email n'a pu partir : prévenez le membre vous-même.",
    ))
  })

  it("puts a server refusal under its field and keeps the dates", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ error: "Une absence de ce membre couvre déjà une partie de ces dates : modifiez-la plutôt.", code: "overlap" }, 422)))
    setup()
    fillDates("2031-03-10", "2031-03-20")
    fireEvent.click(within(section()).getByRole("button", { name: "Voir ce qui sera annulé" }))
    const from = within(section()).getByLabelText("Du")
    await waitFor(() => expect(from).toHaveAttribute("aria-invalid", "true"))
    expect(from).toHaveAccessibleDescription(/couvre déjà une partie de ces dates/)
    expect(from).toHaveValue("2031-03-10")
  })

  it("confirms inline before deleting, names the member, and gives the focus back on Escape", async () => {
    setup([{ id: "a1", fromDay: "2031-03-10", untilDay: "2031-03-20", createdByType: "volunteer" }])
    expect(within(section()).getByText("Indiquée par le membre")).toBeInTheDocument()
    const opener = within(section()).getByRole("button", { name: /^Supprimer l'absence\W+Du lundi 10 mars au jeudi 20 mars$/ })
    fireEvent.click(opener)
    const group = within(section()).getByRole("group", { name: "Supprimer l'absence à venir de Lukas Meier ?" })
    const keep = within(group).getByRole("button", { name: "Non, garder" })
    await waitFor(() => expect(keep).toHaveFocus())
    fireEvent.keyDown(group, { key: "Escape" })
    await waitFor(() => expect(within(section()).getByRole("button", { name: /^Supprimer l'absence\W+Du lundi/ })).toHaveFocus())
  })

  it("ends an absence under way and shows a failure as an error", async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => json({ error: "Absence introuvable ou déjà terminée." }, 404))
      .mockImplementationOnce(() => json({ success: true }))
    vi.stubGlobal("fetch", fetchMock)
    setup([{ id: "a1", fromDay: "2031-02-20", untilDay: "2031-03-20", createdByType: "admin" }])
    const end = () => within(section()).getByRole("button", { name: /^Terminer l'absence\W+En cours/ })
    fireEvent.click(end())
    fireEvent.click(within(within(section()).getByRole("group", { name: "Terminer aujourd'hui l'absence de Lukas Meier ?" })).getByRole("button", { name: "Terminer l'absence" }))
    await waitFor(() => expect(document.getElementById("member-absence-result")).toHaveTextContent("Erreur : Absence introuvable ou déjà terminée."))
    expect(document.getElementById("member-absence-result")).toHaveClass("bg-red-50")
    fireEvent.click(end())
    fireEvent.click(within(within(section()).getByRole("group")).getByRole("button", { name: "Terminer l'absence" }))
    await waitFor(() => expect(document.getElementById("member-absence-result")).toHaveTextContent("Absence terminée : le membre est de nouveau disponible dès aujourd'hui."))
    expect(fetchMock).toHaveBeenLastCalledWith("/api/admin/members/vol-1/absences/a1", { method: "DELETE" })
    expect(within(section()).queryByText(/En cours/)).not.toBeInTheDocument()
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})

describe("MemberAbsences, a refusal of the preview", () => {
  it("moves the focus to the field the server refused, with its error", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ error: "Une absence dure au plus un an.", code: "too_long" }, 422)))
    render(<MemberAbsences memberId="vol-1" memberName="Lukas Meier" today="2031-03-01" initialAbsences={[]} />)
    const sec = screen.getByRole("region", { name: "Absences" })
    fireEvent.click(within(sec).getByRole("button", { name: "Enregistrer une absence" }))
    fireEvent.change(within(sec).getByLabelText("Du"), { target: { value: "2031-03-10" } })
    fireEvent.change(within(sec).getByLabelText("Au"), { target: { value: "2031-03-20" } })
    fireEvent.click(within(sec).getByRole("button", { name: "Voir ce qui sera annulé" }))
    const until = within(sec).getByLabelText("Au")
    await waitFor(() => expect(until).toHaveFocus())
    expect(until).toHaveAccessibleDescription(/Erreur : Une absence dure au plus un an\./)
  })
})

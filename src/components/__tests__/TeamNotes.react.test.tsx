/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@/i18n/testing-render"
import TeamNotesCard from "@/components/public/TeamNotesCard"
import TeamNotesPanel from "@/components/admin/TeamNotesPanel"
import type { TeamNotesData, TeamNoteView } from "@/lib/team-notes"

// Notes between teams (#1928): the volunteer's card and the organisers' panel. Focus never drops,
// a text that could not be sent stays in its field, and deleting asks first.

const LINK = "t".repeat(16)
const note = (id: string, over: Partial<TeamNoteView> = {}): TeamNoteView => ({ id, text: `mot ${id}`, author: "Léa", createdAt: "2027-01-05T13:05:00Z", mine: false, ...over })
const page = (notes: TeamNoteView[], writeShiftId: string | null = "s1"): TeamNotesData => ({ available: true, signedAs: "Marc", roles: [{ roleName: "Accueil", writeShiftId, notes }] })
const json = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body })

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function show(first: TeamNotesData, answer?: { body: unknown; status?: number }) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method ? json(answer?.body, answer?.status) : json(first)))
  vi.stubGlobal("fetch", fetchMock)
  render(<TeamNotesCard token={LINK} timeZone="Europe/Zurich" />)
  return fetchMock
}

describe("TeamNotesCard", () => {
  it("shows nothing while the notes are off", async () => {
    const f = show({ available: false })
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  })

  it("lists the notes with author and date, and says when one can write", async () => {
    show(page([note("1"), note("2", { author: null })], null))
    const items = await screen.findAllByRole("listitem")
    expect(items[0]).toHaveTextContent("Léa, mardi 5 janvier à 14h05")
    expect(items[1]).toHaveTextContent("Une personne de l'équipe")
    expect(screen.getByText("Tu pourras laisser un mot dès le début de ton créneau.")).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Supprimer/ })).not.toBeInTheDocument()
  })

  it("posts a note, empties the field, keeps focus there and says it", async () => {
    const f = show(page([]), { body: page([note("9", { mine: true })]), status: 201 })
    const field = await screen.findByRole("textbox", { name: "Laisser un mot à l'équipe" })
    expect(field).toHaveAccessibleDescription(/signé « Marc ».*90 jours/)
    fireEvent.change(field, { target: { value: "Plus de lait" } })
    fireEvent.click(screen.getByRole("button", { name: "Laisser ce mot" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Ton mot est enregistré."))
    expect(field).toHaveValue("")
    expect(field).toHaveFocus()
    expect(JSON.parse(String(f.mock.calls[1][1]?.body))).toEqual({ shiftId: "s1", text: "Plus de lait" })
  })

  it("keeps the text on a failure, with the reason linked to the field", async () => {
    show(page([]), { body: { error: "boom" }, status: 500 })
    const field = await screen.findByRole("textbox")
    fireEvent.change(field, { target: { value: "Plus de lait" } })
    fireEvent.click(screen.getByRole("button", { name: "Laisser ce mot" }))
    await waitFor(() => expect(field).toHaveAccessibleDescription(/n'a pas pu être enregistré/))
    expect(field).toHaveValue("Plus de lait")
    expect(field).toBeInvalid()
    expect(field).toHaveFocus()
  })

  it("the notes turned off during a deletion: focus stays on what is left, and the result is said", async () => {
    show(page([note("1", { mine: true })]), { body: { available: false } })
    fireEvent.click(await screen.findByRole("button", { name: /Supprimer/ }))
    const region = document.getElementById("team-notes")!
    // Without a box (« contents »), even for a frame, a browser drops the focus; jsdom does not.
    const boxes: string[] = []
    const seen = new MutationObserver(() => boxes.push(region.className))
    fireEvent.click(screen.getAllByRole("button", { name: /supprimer/i }).at(-1)!)
    seen.observe(region, { attributes: true, attributeFilter: ["class"] })
    await waitFor(() => expect(screen.queryByRole("heading")).toBeNull())
    expect(region).toHaveFocus()
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/supprimé/))
    await new Promise((r) => setTimeout(r, 40))
    seen.disconnect()
    expect([...boxes, region.className]).not.toContain("contents")
  })

  it("sends nothing for an empty field", async () => {
    const f = show(page([]))
    fireEvent.click(await screen.findByRole("button", { name: "Laisser ce mot" }))
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveAccessibleDescription(/Écris d'abord ton mot/))
    expect(f).toHaveBeenCalledTimes(1)
  })

  it("asks before deleting one's own note, and Escape gives focus back", async () => {
    show(page([note("1", { mine: true }), note("2")]), { body: page([note("2")]) })
    const button = await screen.findByRole("button", { name: /^Supprimer ton mot, mardi/ })
    fireEvent.click(button)
    expect(screen.getByRole("button", { name: "Non, garder ce mot" })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" })
    expect(button).toHaveFocus()
    fireEvent.click(button)
    fireEvent.click(screen.getByRole("button", { name: "Oui, supprimer" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Ton mot est supprimé."))
    expect(screen.getByRole("heading", { name: "Les mots de l'équipe" })).toHaveFocus()
  })
})

describe("TeamNotesPanel", () => {
  it("groups by poste, deletes after a confirmation and moves to the next note", async () => {
    const f = vi.fn(async () => json({ success: true }))
    vi.stubGlobal("fetch", f)
    const n = (id: string, roleName: string) => ({ id, roleName, text: `mot ${id}`, author: "Léa Roy", createdAt: "2027-01-05T13:05:00Z", byOrganisation: false })
    render(<TeamNotesPanel eventId="evt" orgName="Les Amis du Château" initialNotes={[n("1", "Bar"), n("2", "Accueil")]} timeZone="Europe/Zurich" />)
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Bar", "Accueil"])
    const first = screen.getAllByRole("listitem")[0]
    fireEvent.click(within(first).getByRole("button", { name: /Supprimer le mot de Léa Roy/ }))
    fireEvent.click(screen.getByRole("button", { name: "Oui, supprimer" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Mot supprimé."))
    expect(f).toHaveBeenCalledWith("/api/admin/events/evt/team-notes/1", { method: "DELETE" })
    expect(screen.queryByText("mot 1")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Supprimer/ })).toHaveFocus()
  })

  const ours = { id: "9", roleName: "Bar", text: "Chambre froide réparée", author: "Les Amis du Château", createdAt: "2027-01-06T13:05:00Z", byOrganisation: true }
  const theirs = { id: "1", roleName: "Bar", text: "Plus de lait", author: "Léa Roy", createdAt: "2027-01-05T13:05:00Z", byOrganisation: false }
  const panel = (postes: string[] | null, notes = [theirs]) => <TeamNotesPanel eventId="evt" orgName="Les Amis du Château" initialNotes={notes} timeZone="Europe/Zurich" postes={postes} />

  it("offers the email on the organisation's notes only, by the note's id, and nothing while the setting is off", () => {
    const { rerender } = render(panel(["Bar"], [ours, theirs]))
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/admin/events/evt/message?mot=9#message-write"])
    expect(screen.getByRole("link")).toHaveAccessibleName("Envoyer par email votre mot, mercredi 6 janvier à 14h05, poste Bar")
    rerender(panel(null, [ours, theirs]))
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Écrire un mot à un poste" })).not.toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: /^Supprimer/ })).toHaveLength(2)
  })

  it("asks for the poste, shows the note first and gives the focus back to the button", async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => json({ note: ours }, 201))
    vi.stubGlobal("fetch", f)
    render(panel(["Accueil", "Bar"]))
    fireEvent.click(screen.getByRole("button", { name: "Écrire un mot à un poste" }))
    const poste = screen.getByRole("combobox", { name: "Poste" })
    expect(poste).toHaveFocus()
    expect(poste).toHaveValue("")
    expect(screen.getByRole("textbox", { name: "Votre mot" })).toHaveAccessibleDescription(/Signé « Les Amis du Château »/)
    fireEvent.change(screen.getByRole("textbox", { name: "Votre mot" }), { target: { value: "Chambre froide réparée" } })
    fireEvent.click(screen.getByRole("button", { name: "Afficher ce mot" }))
    await waitFor(() => expect(poste).toHaveAccessibleDescription("Choisissez le poste."))
    expect(poste).toHaveFocus()
    expect(f).not.toHaveBeenCalled()
    fireEvent.change(poste, { target: { value: "Bar" } })
    const send = screen.getByRole("button", { name: "Afficher ce mot" })
    fireEvent.click(send)
    fireEvent.click(send)
    await waitFor(() => expect(screen.getByText("Mot affiché pour l'équipe du poste « Bar ».")).toBeInTheDocument())
    expect(f).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({ roleName: "Bar", text: "Chambre froide réparée" })
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Chambre froide réparée")
    expect(screen.getByRole("button", { name: "Écrire un mot à un poste" })).toHaveFocus()
  })

  it("keeps the text on a failure, when closed and across another « Secteur »", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline") }))
    const { rerender } = render(panel(["Bar"]))
    fireEvent.click(screen.getByRole("button", { name: "Écrire un mot à un poste" }))
    const field = () => screen.getByRole("textbox", { name: "Votre mot" })
    expect(field()).toHaveFocus()
    fireEvent.change(field(), { target: { value: "x".repeat(501) } })
    fireEvent.click(screen.getByRole("button", { name: "Afficher ce mot" }))
    await waitFor(() => expect(field()).toHaveAccessibleDescription(/trop long : 500 caractères au plus.*501\/500/))
    fireEvent.change(field(), { target: { value: "Fût changé" } })
    fireEvent.click(screen.getByRole("button", { name: "Afficher ce mot" }))
    await waitFor(() => expect(field()).toHaveAccessibleDescription(/toujours dans le champ/))
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }))
    rerender(panel(["Accueil"], []))
    expect(screen.queryByText("Plus de lait")).not.toBeInTheDocument()
    const resume = screen.getByRole("button", { name: "Reprendre votre mot" })
    expect(resume).toHaveFocus()
    // Written for Bar: never sent to the only poste of the other sector without a choice.
    fireEvent.click(resume)
    expect(field()).toHaveValue("Fût changé")
    expect(screen.getByRole("combobox", { name: "Poste" })).toHaveValue("")
    expect(screen.getByRole("combobox", { name: "Poste" })).toHaveFocus()
    // A sector without a poste to write to keeps the text too.
    rerender(panel([], []))
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    rerender(panel(["Accueil", "Bar"], []))
    expect(field()).toHaveValue("Fût changé")
    expect(screen.getByRole("combobox", { name: "Poste" })).toHaveValue("Bar")
  })

  it("leaves a note saved after a change of « Secteur » out of the other sector's list, and the focus where it is", async () => {
    let answer: (v: unknown) => void = () => {}
    vi.stubGlobal("fetch", vi.fn(() => new Promise((r) => { answer = r })))
    const outside = document.createElement("button")
    document.body.append(outside)
    const { rerender } = render(panel(["Bar"]))
    fireEvent.click(screen.getByRole("button", { name: "Écrire un mot à un poste" }))
    fireEvent.change(screen.getByRole("textbox", { name: "Votre mot" }), { target: { value: "Chambre froide réparée" } })
    fireEvent.click(screen.getByRole("button", { name: "Afficher ce mot" }))
    outside.focus()
    rerender(panel(["Accueil"], []))
    answer(json({ note: ours }, 201))
    await waitFor(() => expect(screen.getByText("Mot affiché pour l'équipe du poste « Bar ».")).toBeInTheDocument())
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument()
    expect(outside).toHaveFocus()
    outside.remove()
  })
})

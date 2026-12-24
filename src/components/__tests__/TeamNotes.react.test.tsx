/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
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
    const field = await screen.findByRole("textbox", { name: "Laisser un mot à l'équipe suivante" })
    expect(field).toHaveAccessibleDescription(/rien de personnel.*signé « Marc ».*90 jours/)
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
    const n = (id: string, roleName: string) => ({ id, roleName, text: `mot ${id}`, author: "Léa Roy", createdAt: "2027-01-05T13:05:00Z" })
    render(<TeamNotesPanel eventId="evt" initialNotes={[n("1", "Bar"), n("2", "Accueil")]} timeZone="Europe/Zurich" />)
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Bar", "Accueil"])
    const first = screen.getAllByRole("listitem")[0]
    fireEvent.click(within(first).getByRole("button", { name: /Supprimer le mot de Léa Roy/ }))
    fireEvent.click(screen.getByRole("button", { name: "Oui, supprimer" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Mot supprimé."))
    expect(f).toHaveBeenCalledWith("/api/admin/events/evt/team-notes/1", { method: "DELETE" })
    expect(screen.queryByText("mot 1")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Supprimer/ })).toHaveFocus()
  })
})

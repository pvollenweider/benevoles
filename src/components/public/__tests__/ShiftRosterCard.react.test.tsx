/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, within, fireEvent, waitFor } from "@/i18n/testing-render"

import ShiftRosterCard, { type RosterData } from "../ShiftRosterCard"
import type { RosterViewerState, ShiftRosterEntry } from "@/lib/shift-roster"
import { textsOf } from "@/i18n/testing"

const ROSTER_EMPTY_TEXT = textsOf("shiftRoster")("none")

// « Qui est inscrit » (#1068): names, then the number of the others without their names; the
// volunteer's own choice is two radios (« Visibilité »), saved by a button.
describe("ShiftRosterCard", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })
  const at = { date: "2031-06-06T00:00:00.000Z", startTime: "10:00", endTime: "12:00" }
  const entry = (shiftId: string, names: string[], othersCount: number, own = true): ShiftRosterEntry => ({ shiftId, label: shiftId, ...at, names, othersCount, own })
  const card = (state: RosterViewerState, shifts: ShiftRosterEntry[] = [], eventPageUrl: string | null = null) =>
    <ShiftRosterCard token="tok" data={{ available: true, displayName: "Léa F.", state, shifts }} beginChange={() => () => {}} eventPageUrl={eventPageUrl} />
  const renderCard = (shifts: ShiftRosterEntry[]) => render(card("hidden", shifts, "https://club.example/fete"))
  const shiftBlock = (label: string) => screen.getByRole("heading", { level: 3, name: new RegExp(`^${label}`) }).parentElement!
  const answer = (next: RosterData) => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => next })
    vi.stubGlobal("fetch", fetchMock)
    return fetchMock
  }
  const radio = (name: string) => screen.getByRole("radio", { name })
  const save = () => fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }))
  const sentBody = (fetchMock: ReturnType<typeof vi.fn>) => JSON.parse(fetchMock.mock.calls[0][1].body)

  it("after the names, « et N autre(s) bénévole(s) » outside the list; alone, « N autre(s) bénévole(s), sans nom affiché »", () => {
    renderCard([entry("Bar", ["Aline M.", "Bruno K."], 3), entry("Caisse", ["Chloé R."], 1), entry("Accueil", [], 1), entry("Vestiaire", [], 4), entry("Rangement", ["Dan V."], 0)])
    const region = screen.getByRole("region", { name: "Qui est inscrit" })
    // No introduction any more: the heading, then the shifts.
    expect(region.querySelector("h2")!.nextElementSibling!.querySelector("h3")).not.toBeNull()

    const bar = shiftBlock("Bar")
    // The list counts the people named only; the count follows it.
    expect(within(bar).getAllByRole("listitem")).toHaveLength(2)
    expect(within(bar).getByText("et 3 autres bénévoles").tagName).toBe("P")
    expect(within(shiftBlock("Caisse")).getByText("et 1 autre bénévole")).toBeInTheDocument()

    const accueil = shiftBlock("Accueil")
    expect(within(accueil).queryByRole("list")).toBeNull()
    expect(within(accueil).getByText("1 autre bénévole, sans nom affiché")).toBeInTheDocument()
    expect(within(shiftBlock("Vestiaire")).getByText("4 autres bénévoles, sans nom affiché")).toBeInTheDocument()

    const rangement = shiftBlock("Rangement")
    expect(within(rangement).queryByText(/autre/)).toBeNull()
    expect(screen.queryByText(ROSTER_EMPTY_TEXT)).toBeNull()
  })

  it("prints « Léa F. » with a non-breaking space, speaks « Léa, initiale F », each once", () => {
    renderCard([entry("Bar", ["Aline M."], 0)])
    const item = screen.getByRole("listitem")
    expect(item.querySelector('[aria-hidden="true"]')!.textContent).toBe("Aline\u00a0M.")
    expect(item.querySelector(".sr-only")!.textContent).toBe("Aline, initiale M")
    // The first option is the same name: printed, and spoken as the radio's name.
    expect(radio("Léa, initiale F")).toBeInTheDocument()
  })

  it("the date printed short, spoken whole", () => {
    renderCard([entry("Bar", [], 0)])
    const h3 = screen.getByRole("heading", { level: 3, name: /^Bar/ })
    expect(h3.querySelector('[aria-hidden="true"]')!.textContent).toBe("ven. 6 juin")
    expect(h3.querySelector(".sr-only")!.textContent).toBe("vendredi 6 juin")
  })

  it("no confirmed shift: the empty sentence", () => {
    renderCard([])
    expect(screen.getByText(ROSTER_EMPTY_TEXT)).toBeInTheDocument()
  })

  it("only the viewer's own shifts, « personne d'autre » when alone, and the link to the others", () => {
    renderCard([entry("Bar", ["Aline M."], 0), entry("Accueil", ["Zoé R."], 2, false), entry("Vestiaire", [], 0)])
    expect(screen.queryByRole("heading", { level: 3, name: /^Accueil/ })).toBeNull()
    expect(screen.queryByText("Zoé R.")).toBeNull()
    expect(within(shiftBlock("Vestiaire")).getByText("Personne d'autre pour l'instant.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Voir qui est inscrit sur les autres créneaux" })).toHaveAttribute("href", "https://club.example/fete?inscrits=1")
  })

  it("no link to the event page while it is not published", () => {
    render(card("hidden"))
    expect(screen.queryByRole("link", { name: /autres créneaux/ })).toBeNull()
  })

  it("two radios, the saved one checked, and the guide", () => {
    render(card("hidden"))
    const group = screen.getByRole("group", { name: /^Visibilité\s*Sur le planning, les autres me voient comme/ })
    expect(within(group).getAllByRole("radio")).toHaveLength(2)
    expect(radio("Bénévole anonyme")).toBeChecked()
    expect(radio("Léa, initiale F")).not.toBeChecked()
    expect(screen.getByText(/Tu peux changer d'avis quand tu veux\./)).toBeInTheDocument()
    const more = screen.getByRole("link", { name: "En savoir plus sur « Qui est inscrit » (ouvre dans un nouvel onglet)" })
    expect(more).toHaveAttribute("href", "/doc/ma-page-personnelle#qui-est-inscrit")
    expect(more).toHaveAttribute("target", "_blank")
  })

  it("selecting saves nothing (arrow keys select): the button does", async () => {
    const fetchMock = answer({ available: true, displayName: "Léa F.", state: "hidden", shifts: [] })
    render(card("visible"))
    expect(radio("Léa, initiale F")).toBeChecked()
    fireEvent.click(radio("Bénévole anonyme"))
    expect(fetchMock).not.toHaveBeenCalled()
    save()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(sentBody(fetchMock)).toEqual({ visible: false, noticeVersion: "2026-12-28" })
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("C'est enregistré : les autres ne voient plus ton nom."))
  })

  it("the same choice again: said, nothing sent", async () => {
    const fetchMock = answer({ available: true, displayName: "Léa F.", state: "hidden", shifts: [] })
    render(card("hidden"))
    save()
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("C'est déjà ton choix."))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("a choice waiting since the sign-up: none checked; without one, the error on the field, which takes the focus", async () => {
    const fetchMock = answer({ available: true, displayName: "Léa F.", state: "visible", shifts: [] })
    render(card("pending"))
    expect(screen.getByText("Ton nom n'est pas affiché pour l'instant. Fais ton choix, puis enregistre.")).toBeInTheDocument()
    for (const r of screen.getAllByRole("radio")) expect(r).not.toBeChecked()
    const first = radio("Léa, initiale F")
    let readOnFocus: string | null = null
    first.addEventListener("focus", () => { readOnFocus = document.getElementById(first.getAttribute("aria-describedby") ?? "")?.textContent ?? null })
    save()
    // Already there when the focus arrives: a screen reader reads it with the radio.
    expect(readOnFocus).toBe("Choisis comment les autres te voient.")
    expect(first).toHaveFocus()
    expect(first).toHaveAttribute("aria-invalid", "true")
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(first)
    expect(first).toHaveAttribute("aria-invalid", "false")
    save()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(sentBody(fetchMock)).toEqual({ visible: true, noticeVersion: "2026-12-28" })
  })

  it("while saving, a second tap sends nothing; a failure keeps the choice made and says so", async () => {
    let resolve: (v: unknown) => void = () => {}
    const fetchMock = vi.fn().mockReturnValue(new Promise((r) => { resolve = r }))
    vi.stubGlobal("fetch", fetchMock)
    render(card("hidden"))
    fireEvent.click(radio("Léa, initiale F"))
    save()
    const button = await screen.findByRole("button", { name: "Enregistrement…" })
    expect(button).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(button)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // Nor does a new pick slip in, to be lost with the answer.
    fireEvent.click(radio("Bénévole anonyme"))
    expect(radio("Léa, initiale F")).toBeChecked()
    resolve({ ok: false, status: 500, json: async () => ({}) })
    await waitFor(() => expect(screen.getByRole("alert")).not.toBeEmptyDOMElement())
    expect(radio("Léa, initiale F")).toBeChecked()
    expect(screen.getByRole("button", { name: "Enregistrer" })).not.toHaveAttribute("aria-disabled")
  })

  it("a known minor: no choice, the sentence", () => {
    render(card("minor"))
    expect(screen.queryByRole("radio")).toBeNull()
    expect(screen.getByText("Les noms des bénévoles de moins de 18 ans ne sont jamais montrés aux autres bénévoles.")).toBeInTheDocument()
  })

  it("a name shown under the first text: checked, and a button; accepting the wider audience moves the focus to the choice", async () => {
    const fetchMock = answer({ available: true, displayName: "Léa F.", state: "visible", shifts: [] })
    const { rerender } = render(card("visible_confirmed"))
    expect(radio("Léa, initiale F")).toBeChecked()
    const widen = screen.getByRole("button", { name: "Le leur montrer aussi" })
    expect(widen).toHaveAccessibleDescription("Les membres invités ne le voient pas encore.")
    widen.focus()
    fireEvent.click(widen)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(sentBody(fetchMock)).toEqual({ visible: true, noticeVersion: "2026-12-28" })
    // The page applies the answer: the button goes, the focus lands on the checked option.
    rerender(card("visible"))
    expect(screen.queryByRole("button", { name: "Le leur montrer aussi" })).toBeNull()
    await waitFor(() => expect(radio("Léa, initiale F")).toHaveFocus())
  })
})

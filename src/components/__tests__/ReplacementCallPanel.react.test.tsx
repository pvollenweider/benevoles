/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@/i18n/testing-render"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

import ReplacementCallPanel from "../admin/ReplacementCallPanel"

type Props = Parameters<typeof ReplacementCallPanel>[0]
const ana = { id: "a", name: "Ana Favre" }, bob = { id: "b", name: "Bob Favre" }
const shift = (id: string, label: string, extra: Partial<Props["shifts"][number]> = {}): Props["shifts"][number] => ({
  id, label, day: "jeudi 3 juillet", shortDay: "jeu. 3 juil.", hours: "de 18:00 à 20:00", placesLeft: 1, requiresApproval: false, waitlist: false, lastCall: null, recipients: [ana, bob], leftOut: [], ...extra,
})
const bar = shift("bar", "Bar", { recipients: [ana], leftOut: [{ ...bob, reason: "declined" }] })
const base: Props = { eventId: "e1", shifts: [bar, shift("caisse", "Caisse")], poolSize: 2, timeZone: "Europe/Zurich" }
const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body })
const dry = answer(200, { recipients: 1, previewName: "Ana", preview: { subject: "Fête : peux-tu dépanner ?", html: "<p>x</p>" } })

describe("ReplacementCallPanel (#1927)", () => {
  const fetchMock = vi.fn()
  beforeEach(() => { fetchMock.mockReset(); refresh.mockReset(); vi.stubGlobal("fetch", fetchMock) })
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })
  const select = () => screen.getByRole("combobox", { name: "Créneau à compléter" })
  const choose = (id: string) => fireEvent.change(select(), { target: { value: id } })
  const trigger = () => screen.getByRole("button", { name: "Voir l'aperçu de l'appel" })
  const openPreview = async () => { fetchMock.mockResolvedValueOnce(dry); fireEvent.click(trigger()); await screen.findByRole("dialog") }

  it("preselects nothing among several shifts, and says what is missing", () => {
    render(<ReplacementCallPanel {...base} />)
    expect(select()).toHaveValue("")
    expect(trigger()).toHaveAttribute("aria-disabled", "true")
    expect(trigger()).toHaveAccessibleDescription("Choisissez un créneau.")
    fireEvent.click(trigger())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows who is written to and who is not, without asking the server", () => {
    render(<ReplacementCallPanel {...base} />)
    choose("bar")
    expect(screen.getByRole("heading", { level: 3, name: "Recevra l'appel (1)" })).toBeInTheDocument()
    expect(screen.getByText("Ana Favre")).toBeInTheDocument()
    expect(screen.getByText(/Bob Favre.*a répondu « Je ne peux pas »/)).toBeInTheDocument()
    choose("caisse")
    expect(screen.getByRole("heading", { level: 3, name: "Recevront l'appel (2)" })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("announces the shift and the count once settled, never the names", () => {
    vi.useFakeTimers()
    render(<ReplacementCallPanel {...base} />)
    choose("caisse")
    act(() => { vi.advanceTimersByTime(500) })
    const status = screen.getAllByRole("status")[0]
    expect(status).toHaveTextContent(/^Caisse.*2 personnes recevront l'appel/)
    expect(status).not.toHaveTextContent("Ana")
  })

  it("previews, sends once, then focuses the result", async () => {
    render(<ReplacementCallPanel {...base} initialShiftId="bar" />)
    await openPreview()
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ shiftId: "bar", dryRun: true })
    fetchMock.mockResolvedValueOnce(answer(200, { sent: 1 }))
    const send = screen.getByRole("button", { name: "Envoyer l'appel à 1 personne" })
    fireEvent.click(send)
    fireEvent.click(send)
    const heading = await screen.findByRole("heading", { level: 3, name: "Appel envoyé à 1 personne" })
    expect(heading).toHaveFocus()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole("button", { name: "Appeler pour un autre créneau" }))
    expect(select()).toHaveFocus()
    expect(select()).toHaveValue("")
  })

  it("keeps the result when the refreshed page has no open shift left", async () => {
    const { rerender } = render(<ReplacementCallPanel {...base} initialShiftId="bar" />)
    await openPreview()
    fetchMock.mockResolvedValueOnce(answer(200, { sent: 1 }))
    fireEvent.click(screen.getByRole("button", { name: "Envoyer l'appel à 1 personne" }))
    await screen.findByRole("heading", { level: 3, name: /Appel envoyé/ })
    rerender(<ReplacementCallPanel {...base} shifts={[]} />)
    expect(screen.getByRole("heading", { level: 3, name: /Appel envoyé/ })).toBeInTheDocument()
  })

  it("ignores a preview that arrives for the shift chosen before", async () => {
    let reply: (v: unknown) => void = () => {}
    fetchMock.mockReturnValueOnce(new Promise((r) => { reply = r }))
    render(<ReplacementCallPanel {...base} initialShiftId="bar" />)
    fireEvent.click(trigger())
    choose("caisse")
    await act(async () => { reply(dry) })
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it.each([
    ["a waitlist", { shifts: [{ ...bar, waitlist: true }] }, /liste d'attente/],
    ["nobody able to come", { shifts: [{ ...bar, recipients: [] }] }, /Aucune des personnes/],
  ])("sends nothing with %s, and says why", (_n, over, text) => {
    render(<ReplacementCallPanel {...base} {...over} initialShiftId="bar" />)
    expect(trigger()).toHaveAttribute("aria-disabled", "true")
    expect(trigger()).toHaveAccessibleDescription(text)
    fireEvent.click(trigger())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("recalls a call already sent, next to the button too", () => {
    render(<ReplacementCallPanel {...base} shifts={[{ ...bar, lastCall: "2031-07-01T08:30:00Z" }]} />)
    expect(trigger()).toHaveAccessibleDescription(/déjà été envoyé pour ce créneau le 1er juillet/)
  })

  it("says an approval shift still needs the organiser's answer", () => {
    render(<ReplacementCallPanel {...base} shifts={[{ ...base.shifts[0], requiresApproval: true }]} />)
    expect(screen.getByText(/vous acceptez ou refusez sa demande/)).toBeInTheDocument()
    expect(screen.queryByText(/prend la place/)).toBeNull()
  })

  it("says several people can answer when several places are free", () => {
    render(<ReplacementCallPanel {...base} shifts={[{ ...bar, placesLeft: 3 }]} />)
    expect(screen.getByText(/Les premières personnes qui répondent prennent les 3 places libres/)).toBeInTheDocument()
  })

  it("explains where the box is when nobody ticked it, and shows nothing without open shift", () => {
    const { rerender, container } = render(<ReplacementCallPanel {...base} poolSize={0} />)
    expect(screen.getByText(/Personne n'a encore coché/)).toBeInTheDocument()
    expect(screen.queryByRole("button")).toBeNull()
    rerender(<ReplacementCallPanel {...base} shifts={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("keeps a refusal readable when it leaves no open shift", async () => {
    const { rerender } = render(<ReplacementCallPanel {...base} initialShiftId="bar" />)
    fetchMock.mockResolvedValueOnce(answer(409, { error: "Ce créneau est complet." }))
    fireEvent.click(trigger())
    await screen.findByRole("alert")
    rerender(<ReplacementCallPanel {...base} shifts={[]} />)
    expect(screen.getByRole("alert")).toHaveTextContent("Ce créneau est complet.")
    expect(trigger()).toBeInTheDocument()
  })

  it.each([
    ["a refusal", () => Promise.resolve(answer(409, { error: "Ce créneau est complet." })), /Ce créneau est complet\. Aucun email n'est parti/, true],
    ["too many messages", () => Promise.resolve(answer(429, { error: "Trop de messages." })), /Aucun email n'est parti/, false],
    ["a server failure", () => Promise.resolve(answer(500, { error: "x" })), /Impossible de savoir si l'appel est parti/, false],
    ["no connection", () => Promise.reject(new Error("offline")), /Impossible de savoir si l'appel est parti/, false],
  ])("says what is known after %s, the shift kept", async (_n, reply, text, refreshed) => {
    render(<ReplacementCallPanel {...base} initialShiftId="bar" />)
    await openPreview()
    fetchMock.mockImplementationOnce(reply)
    fireEvent.click(screen.getByRole("button", { name: "Envoyer l'appel à 1 personne" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(text)
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(select()).toHaveValue("bar")
    expect(refresh).toHaveBeenCalledTimes(refreshed ? 1 : 0)
  })
})

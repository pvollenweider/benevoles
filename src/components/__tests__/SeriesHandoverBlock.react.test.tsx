/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@/i18n/testing-render"
import SeriesHandoverBlock from "@/components/public/SeriesHandoverBlock"
import type { PageSeries } from "@/lib/registration-series-copy"

afterEach(() => {
  cleanup()
  document.body.innerHTML = ""
  vi.unstubAllGlobals()
})

// « Passer la série à quelqu'un d'autre » on the personal page (#1923, lot 5d).

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }))
const series = (handover: PageSeries["handover"] = null): PageSeries => ({
  id: "ser-1", pattern: { weekdays: [2], everyWeeks: 1, monthWeeks: [] }, roleName: "Bar", startTime: "18:00", endTime: "22:00",
  untilDay: "2031-12-30", dates: [], reminder: "eve", remindersOff: false, eveUnavailable: false, handover,
})
const TOKEN = "tok-abcdefghijklmnopqrstuvwxyz012345"

function setup(props: Partial<Parameters<typeof SeriesHandoverBlock>[0]> = {}) {
  const onOpen = vi.fn()
  const view = render(<SeriesHandoverBlock token={TOKEN} series={series()} slotHint=" (Bar, le mardi)" otherOpen={false} onOpen={onOpen} {...props} />)
  return { onOpen, ...view }
}
const opener = () => screen.getByRole("button", { name: /^Passer la série à quelqu'un d'autre/ })
const field = () => screen.getByLabelText("Adresse email de la personne")

describe("SeriesHandoverBlock", () => {
  it("opens on the field, closes the stop panel, and Escape returns to the opener", async () => {
    const { onOpen } = setup()
    fireEvent.click(opener())
    expect(onOpen).toHaveBeenCalled()
    expect(opener()).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("group", { name: "Passer la série à quelqu'un d'autre" })).toBeInTheDocument()
    await waitFor(() => expect(field()).toHaveFocus())
    fireEvent.keyDown(field(), { key: "Escape" })
    await waitFor(() => expect(opener()).toHaveFocus())
    expect(screen.queryByLabelText("Adresse email de la personne")).not.toBeInTheDocument()
  })

  it("asks for the address under the field before sending anything", async () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    setup()
    fireEvent.click(opener())
    fireEvent.click(screen.getByRole("button", { name: "Envoyer la proposition" }))
    await waitFor(() => expect(field()).toHaveFocus())
    expect(field()).toHaveAttribute("aria-invalid", "true")
    expect(field()).toHaveAccessibleDescription(/Erreur : Indique l'adresse email de la personne\./)
    expect(fetch).not.toHaveBeenCalled()
  })

  it("sends, then shows the pending proposal with its end and focuses it", async () => {
    const fetch = vi.fn(() => json({ handover: { id: "h-1", recipientEmail: "sofia.rossi@example.org", status: "open", expiresAt: "2031-03-08T08:00:00.000Z", expiresDay: "2031-03-08" }, emailQueued: true }))
    vi.stubGlobal("fetch", fetch)
    setup()
    fireEvent.click(opener())
    fireEvent.change(field(), { target: { value: " sofia.rossi@example.org " } })
    fireEvent.click(screen.getByRole("button", { name: "Envoyer la proposition" }))
    const pending = await screen.findByText(/Proposée à sofia\.rossi@example\.org/)
    await waitFor(() => expect(pending).toHaveFocus())
    expect(pending).toHaveTextContent("Proposition envoyée. Proposée à sofia.rossi@example.org, en attente de sa réponse jusqu'au samedi 8 mars")
    expect(fetch).toHaveBeenCalledWith(`/api/public/registrations/${TOKEN}/series/ser-1/handover`, expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "sofia.rossi@example.org" }) }))
  })

  it("puts a refused address under the field, and a proposal already made in the alert", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ error: "C'est ta propre adresse : indique celle de la personne qui reprend le créneau.", code: "own_address" }, 422)))
    setup()
    fireEvent.click(opener())
    fireEvent.change(field(), { target: { value: "moi@example.org" } })
    fireEvent.click(screen.getByRole("button", { name: "Envoyer la proposition" }))
    await waitFor(() => expect(field()).toHaveAccessibleDescription(/Erreur : C'est ta propre adresse/))
    expect(field()).toHaveFocus()

    vi.stubGlobal("fetch", vi.fn(() => json({ error: "Une proposition est déjà en cours pour cette série.", code: "exists" }, 409)))
    fireEvent.click(screen.getByRole("button", { name: "Envoyer la proposition" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Erreur : Une proposition est déjà en cours pour cette série.")
  })

  it("withdraws a pending proposal by a button that names the person, then focuses the opener", async () => {
    const fetch = vi.fn(() => json({ withdrawn: true }))
    vi.stubGlobal("fetch", fetch)
    setup({ series: series({ id: "h-1", recipientEmail: "sofia.rossi@example.org", status: "open", expiresDay: "2031-03-08" }) })
    fireEvent.click(screen.getByRole("button", { name: /^Retirer la proposition à sofia\.rossi@example\.org ?\(Bar, le mardi\)$/ }))
    await waitFor(() => expect(opener()).toHaveFocus())
    expect(screen.getByRole("status")).toHaveTextContent("Proposition retirée.")
    expect(fetch).toHaveBeenCalledWith(`/api/public/registrations/${TOKEN}/series/ser-1/handover?handover=h-1`, { method: "DELETE" })
  })

  it("says an accepted proposal waits for the organisation", () => {
    setup({ series: series({ id: "h-1", recipientEmail: "sofia.rossi@example.org", status: "approval", expiresDay: "2031-03-08" }) })
    expect(screen.getByText(/sofia\.rossi@example\.org a accepté de reprendre la série ; la passation doit encore être validée/)).toBeInTheDocument()
  })

  it("says the field's error when Enter leaves the focus in it, again for the same error, and not twice when focus moves", async () => {
    vi.stubGlobal("fetch", vi.fn())
    setup()
    fireEvent.click(opener())
    await waitFor(() => expect(field()).toHaveFocus())
    fireEvent.submit(field().closest("form")!)
    const said = screen.getByText("Erreur : Indique l'adresse email de la personne.")
    expect(said).toHaveAttribute("role", "alert")
    fireEvent.submit(field().closest("form")!)
    const again = screen.getByText("Erreur : Indique l'adresse email de la personne.")
    expect(again).not.toBe(said)
    expect(again).toHaveAttribute("role", "alert")

    const send = screen.getByRole("button", { name: "Envoyer la proposition" })
    send.focus()
    fireEvent.click(send)
    await waitFor(() => expect(field()).toHaveFocus())
    expect(screen.getByText("Erreur : Indique l'adresse email de la personne.")).not.toHaveAttribute("role")
  })

  it("an error goes with the form, closed by hand or by the stop panel", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))))
    const fail = async () => {
      fireEvent.click(opener())
      fireEvent.change(field(), { target: { value: "sofia@example.org" } })
      fireEvent.click(screen.getByRole("button", { name: "Envoyer la proposition" }))
      await screen.findByText(/^Erreur : Connexion impossible/)
    }
    const { rerender } = setup()
    await fail()
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }))
    expect(screen.queryByText(/^Erreur/)).toBeNull()
    await fail()
    rerender(<SeriesHandoverBlock token={TOKEN} series={series()} slotHint="" otherOpen onOpen={() => {}} />)
    expect(screen.queryByText(/^Erreur/)).toBeNull()
  })

  it("says a withdrawal is on its way, and no longer once it failed", async () => {
    let fail!: (e: unknown) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise((_, reject) => { fail = reject })))
    setup({ series: series({ id: "h-1", recipientEmail: "sofia@example.org", status: "open", expiresDay: "2031-03-08" }) })
    fireEvent.click(screen.getByRole("button", { name: /^Retirer la proposition à sofia@example\.org ?\(Bar, le mardi\)$/ }))
    expect(screen.getByRole("status")).toHaveTextContent("Envoi en cours…")
    fail(new TypeError("Failed to fetch"))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/Connexion impossible/))
    expect(screen.getByRole("status")).toBeEmptyDOMElement()
  })

  it("keeps the focus in the block when a reload brings or removes a proposal, and never takes it from elsewhere", async () => {
    const waiting = series({ id: "h-1", recipientEmail: "sofia@example.org", status: "open", expiresDay: "2031-03-08" })
    const block = (s: PageSeries) => <><button type="button">ailleurs</button><SeriesHandoverBlock token={TOKEN} series={s} slotHint="" otherOpen={false} onOpen={() => {}} /></>
    const { rerender } = render(block(series()))
    fireEvent.click(opener())
    await waitFor(() => expect(field()).toHaveFocus())
    rerender(block(waiting))
    expect(screen.getByText(/^Proposée à sofia@example\.org/)).toHaveFocus()
    screen.getByRole("button", { name: "Retirer la proposition à sofia@example.org" }).focus()
    rerender(block(series()))
    expect(opener()).toHaveFocus()
    expect(opener()).toHaveAttribute("aria-expanded", "false")
    screen.getByRole("button", { name: "ailleurs" }).focus()
    rerender(block(waiting))
    expect(screen.getByRole("button", { name: "ailleurs" })).toHaveFocus()
  })

  it.each([
    ["a refused address", () => json({ error: "Cette adresse ne convient pas.", code: "own_address" }, 422), "Erreur : Cette adresse ne convient pas."],
    ["a proposal sent", () => json({ handover: { id: "h-1", recipientEmail: "sofia@example.org", status: "open", expiresDay: "2031-03-08" }, emailQueued: true }), "Proposition envoyée. Proposée à sofia@example.org"],
  ])("the stop panel opened during the send: %s is shown and the focus stays there", async (_, answer, shown) => {
    let respond!: (r: Promise<Response>) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => { respond = resolve })))
    const view = (otherOpen: boolean) => <><button type="button">ailleurs</button><SeriesHandoverBlock token={TOKEN} series={still} slotHint="" otherOpen={otherOpen} onOpen={() => {}} /></>
    const still = series()
    const { rerender, container } = render(view(false))
    fireEvent.click(opener())
    fireEvent.change(field(), { target: { value: "sofia@example.org" } })
    fireEvent.click(screen.getByRole("button", { name: "Envoyer la proposition" }))
    screen.getByRole("button", { name: "ailleurs" }).focus()
    rerender(view(true))
    respond(answer())
    await waitFor(() => expect(container).toHaveTextContent(shown))
    expect(screen.getByRole("button", { name: "ailleurs" })).toHaveFocus()
  })

  it("an address refused once the focus has left the form is an alert, and the focus stays", async () => {
    let respond!: (r: Promise<Response>) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => { respond = resolve })))
    render(<><button type="button">ailleurs</button><SeriesHandoverBlock token={TOKEN} series={series()} slotHint="" otherOpen={false} onOpen={() => {}} /></>)
    fireEvent.click(opener())
    fireEvent.change(field(), { target: { value: "sofia@example.org" } })
    fireEvent.click(screen.getByRole("button", { name: "Envoyer la proposition" }))
    screen.getByRole("button", { name: "ailleurs" }).focus()
    respond(json({ error: "Cette adresse ne convient pas.", code: "own_address" }, 422))
    expect(await screen.findByText("Erreur : Cette adresse ne convient pas.")).toHaveAttribute("role", "alert")
    expect(screen.getByRole("button", { name: "ailleurs" })).toHaveFocus()
  })

  it("closes when the stop panel opens", () => {
    const { rerender } = setup()
    fireEvent.click(opener())
    rerender(<SeriesHandoverBlock token={TOKEN} series={series()} slotHint="" otherOpen onOpen={() => {}} />)
    expect(screen.queryByLabelText("Adresse email de la personne")).not.toBeInTheDocument()
  })
})

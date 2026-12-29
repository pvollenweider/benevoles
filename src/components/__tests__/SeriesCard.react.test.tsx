/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, waitFor, cleanup, within } from "@/i18n/testing-render"
import { textsOutsideCatalogue } from "@/i18n/outside-catalogue"
import { PSEUDO_LOCALE } from "@/i18n/locales"
import { textsIn } from "@/i18n/testing"
import SeriesOfferPanel from "@/components/public/SeriesOfferPanel"
import MySeriesCard from "@/components/public/MySeriesCard"
import SignupSeriesOption from "@/components/public/SignupSeriesOption"
import type { PageSeries, PageSeriesDate, SeriesOffer } from "@/lib/registration-series-copy"

// Series of dates on « Mes inscriptions » (#1921): the offer panel previews before it signs up,
// checks a typed end, says why it failed; the series card counts, unfolds, and says what a stop does.

const TOKEN = "tok-claire-0001"
const pattern = { weekdays: [2], everyWeeks: 1, monthWeeks: [] }
const offer: SeriesOffer = { registrationId: "r1", ruleId: "rule1", pattern, roleName: "Caisse", startTime: "17:00", endTime: "20:00", firstDay: "2031-03-04", ruleUntil: "2031-05-06" }
const json = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

// The reminder's status line: the first of the card, before the handover block's (#1923, lot 5d).
const reminderStatus = () => screen.getAllByRole("status")[0]

describe("SeriesOfferPanel", () => {
  it("takes focus, shows the preview, and signs up on confirm", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      if (body.preview) return json({ preview: { total: 10, free: 7, waiting: 1, full: 1, mine: 1 } })
      return json({ seriesId: "s1", produced: { registered: 7, waiting: 1, requested: 0, refused: 1 } }, 201)
    })
    vi.stubGlobal("fetch", fetchMock)
    const onCreated = vi.fn()
    render(<SeriesOfferPanel token={TOKEN} offer={offer} onClose={() => undefined} onCreated={onCreated} />)
    expect(screen.getByRole("heading", { name: "Venir chaque mardi" })).toHaveFocus()
    expect(screen.getByText("Calcul des dates…")).toBeInTheDocument()
    await screen.findByText(/^10 dates :/)
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/public/registrations/${TOKEN}/series`)
    fireEvent.click(screen.getByRole("button", { name: "M'inscrire chaque mardi" }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith({ seriesId: "s1", produced: { registered: 7, waiting: 1, requested: 0, refused: 1 } }))
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ registrationId: "r1", untilDay: null })
  })

  it("refuses an end outside the rule and says which dates are allowed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ preview: { total: 3, free: 2, waiting: 0, full: 0, mine: 1 } })))
    render(<SeriesOfferPanel token={TOKEN} offer={offer} onClose={() => undefined} onCreated={() => undefined} />)
    await screen.findByText(/^3 dates :/)
    fireEvent.click(screen.getByRole("button", { name: "Choisir une autre date de fin" }))
    const input = screen.getByLabelText("Dernière date")
    expect(input).toHaveValue("2031-05-06")
    fireEvent.change(input, { target: { value: "2031-06-01" } })
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByText(/^Choisis une date entre le/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "M'inscrire chaque mardi" })).toHaveAttribute("aria-disabled", "true")
  })

  it("closes on Escape and « Pas maintenant », and announces a server refusal once", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: RequestInit) =>
      JSON.parse(String(init?.body)).preview ? json({ preview: { total: 2, free: 1, waiting: 0, full: 0, mine: 1 } }) : json({ error: "Tu suis déjà ce créneau." }, 409)))
    const onClose = vi.fn()
    render(<SeriesOfferPanel token={TOKEN} offer={offer} onClose={onClose} onCreated={() => undefined} />)
    await screen.findByText(/^2 dates :/)
    fireEvent.click(screen.getByRole("button", { name: "M'inscrire chaque mardi" }))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Tu suis déjà ce créneau."))
    fireEvent.keyDown(screen.getByRole("region", { name: "Venir chaque mardi" }), { key: "Escape" })
    fireEvent.click(screen.getByRole("button", { name: "Pas maintenant" }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

const date = (day: string, status: string | null, extra: Partial<PageSeriesDate> = {}): PageSeriesDate => ({
  day, outcome: status === null ? "refused" : "registered", reason: status === null ? "full" : null, past: false,
  registration: status === null ? null : { id: `r-${day}`, status, waitingPosition: status === "waiting" ? 1 : null, volunteerIsMine: true, selfCancel: { allowed: day !== "2031-03-04" } },
  ...extra,
})
const series: PageSeries = {
  id: "s1", pattern, roleName: "Caisse", startTime: "17:00", endTime: "20:00", untilDay: "2031-05-06", reminder: "none", remindersOff: false, eveUnavailable: false,
  dates: [date("2031-02-25", "active", { past: true }), date("2031-03-04", "active"), date("2031-03-11", "active"), date("2031-03-18", "waiting"), date("2031-03-25", null)],
}

function renderCard(over: Partial<Parameters<typeof MySeriesCard>[0]> = {}) {
  const props: Parameters<typeof MySeriesCard>[0] = {
    token: TOKEN, series, open: { ahead: true, past: false }, onToggle: vi.fn(), rowId: (id) => `card-${id}`,
    controlsFor: (id) => ({ until: null, trigger: <button type="button">Annuler {id}</button>, panels: null }),
    contactsFor: () => [{ label: "Organisation", text: "contact@example.org", href: "mailto:contact@example.org" }],
    seriesOf: () => "s1", stopOpen: false, onStopOpen: vi.fn(), onStopKeep: vi.fn(), onStopped: vi.fn(), ...over,
  }
  render(<MySeriesCard {...props} />)
  return props
}

describe("MySeriesCard", () => {
  it("says under a date that it is held outside volunteering (#1929), only for that date", () => {
    renderCard({ isOutsideVolunteering: (id) => id === "r-2031-03-11" })
    expect(screen.getByText("Hors bénévolat").closest("li")).toHaveAttribute("id", "card-r-2031-03-11")
  })

  it("offers three reminder choices in a named group and saves the one chosen, with the slot (#1933)", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) => json({ mode: "eve" }))
    vi.stubGlobal("fetch", fetchMock)
    renderCard()
    const group = screen.getByRole("group", { name: /^Rappels avant tes dates ?\(Caisse, de 17h à 20h\)/ })
    expect(group).toHaveAccessibleDescription(/agenda.*enregistré dès que tu le changes/)
    const radios = within(group).getAllByRole("radio")
    expect(radios.map((r) => r.getAttribute("value"))).toEqual(["none", "eve", "monthly"])
    expect(within(group).getByRole("radio", { name: "Pas de rappel" })).toBeChecked()
    expect(within(group).getByRole("radio", { name: /^Un récapitulatif chaque mois ?\(vers le 25/ })).toBeInTheDocument()
    fireEvent.click(within(group).getByRole("radio", { name: "La veille de chaque date" }))
    expect(within(group).getByRole("radio", { name: "La veille de chaque date" })).toBeChecked()
    await waitFor(() => expect(reminderStatus()).toHaveTextContent("Rappel la veille activé (Caisse, de 17h à 20h)."))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/public/registrations/${TOKEN}/series/s1/reminder`)
    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ mode: "eve" })
    expect(group).toHaveAccessibleDescription(/la veille de chaque date/)
  })

  it("walking through the options saves only the last one (#1933)", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) => json({ mode: "monthly" }))
    vi.stubGlobal("fetch", fetchMock)
    renderCard()
    const group = screen.getByRole("group", { name: /^Rappels avant tes dates/ })
    fireEvent.click(within(group).getByRole("radio", { name: "La veille de chaque date" }))
    fireEvent.click(within(group).getByRole("radio", { name: /^Un récapitulatif chaque mois/ }))
    await waitFor(() => expect(reminderStatus()).toHaveTextContent("Récapitulatif mensuel activé (Caisse, de 17h à 20h)."))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ mode: "monthly" })
  })

  it("goes back to the saved choice and says why when it is not saved (#1933)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "boom" }, 500)))
    renderCard()
    const group = screen.getByRole("group", { name: /^Rappels avant tes dates/ })
    fireEvent.click(within(group).getByRole("radio", { name: "La veille de chaque date" }))
    await waitFor(() => expect(screen.getByText("Le choix n'a pas pu être enregistré. Réessaie.")).toBeInTheDocument())
    expect(within(group).getByRole("radio", { name: "Pas de rappel" })).toBeChecked()
    expect(group).toHaveAccessibleDescription(/Réessaie/)
  })

  it("a newer choice made while a save fails is still saved (#1933)", async () => {
    let first = true
    let release: () => void = () => {}
    const fetchMock = vi.fn(async (..._args: unknown[]) => {
      if (first) {
        first = false
        await new Promise<void>((r) => { release = r })
        return json({ error: "boom" }, 500)
      }
      return json({ mode: "monthly" })
    })
    vi.stubGlobal("fetch", fetchMock)
    renderCard()
    const group = screen.getByRole("group", { name: /^Rappels avant tes dates/ })
    fireEvent.click(within(group).getByRole("radio", { name: "La veille de chaque date" }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    fireEvent.click(within(group).getByRole("radio", { name: /^Un récapitulatif chaque mois/ }))
    release()
    await waitFor(() => expect(reminderStatus()).toHaveTextContent("Récapitulatif mensuel activé (Caisse, de 17h à 20h)."))
    expect(JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body))).toEqual({ mode: "monthly" })
    expect(within(group).getByRole("radio", { name: /^Un récapitulatif chaque mois/ })).toBeChecked()
  })

  it("leaving before the pause ends still saves the choice (#1933)", () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) => json({ mode: "eve" }))
    vi.stubGlobal("fetch", fetchMock)
    renderCard()
    fireEvent.click(screen.getByRole("radio", { name: "La veille de chaque date" }))
    expect(fetchMock).not.toHaveBeenCalled()
    cleanup()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect(init.keepalive).toBe(true)
    expect(JSON.parse(String(init.body))).toEqual({ mode: "eve" })
  })

  it("with the event's reminders off, keeps the choice and says it waits (#1933)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ mode: "monthly" })))
    renderCard({ series: { ...series, remindersOff: true } })
    const group = screen.getByRole("group", { name: /^Rappels avant tes dates/ })
    expect(group).toHaveAccessibleDescription(/rappels automatiques sont coupés.*s'appliquera/)
    fireEvent.click(within(group).getByRole("radio", { name: /^Un récapitulatif chaque mois/ }))
    await waitFor(() => expect(reminderStatus()).toHaveTextContent("Choix enregistré (Caisse, de 17h à 20h)."))
  })

  it("titles the series, sums up the dates ahead and lists each with its controls", () => {
    renderCard()
    expect(screen.getByRole("heading", { name: /^Chaque mardi · Caisse, de 17h à 20h$/ })).toBeInTheDocument()
    expect(screen.getByText("2 places confirmées · 1 en liste d'attente · 1 sans place")).toBeInTheDocument()
    expect(screen.getByText("Les 4 dates à venir")).toBeInTheDocument()
    expect(screen.getByText("Dates passées (1)")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Annuler r-2031-03-11" })).toBeInTheDocument()
    expect(document.getElementById("card-r-2031-03-18")).not.toBeNull()
  })

  it("says what the stop cancels and keeps, with whom to tell, then stops", async () => {
    const fetchMock = vi.fn(async (_url: string) => json({ cancelled: 2, kept: ["2031-03-04"] }))
    vi.stubGlobal("fetch", fetchMock)
    const props = renderCard({ stopOpen: true })
    const dialog = screen.getByRole("alertdialog", { name: /^Ne plus venir chaque mardi ?\(Caisse, de 17h à 20h\) \?$/ })
    expect(dialog).toHaveTextContent("2 prochaines dates seront annulées")
    expect(dialog).toHaveTextContent("contact@example.org")
    fireEvent.click(screen.getByRole("button", { name: "Arrêter et annuler mes prochaines dates" }))
    await waitFor(() => expect(props.onStopped).toHaveBeenCalledWith({ cancelled: 2, kept: ["2031-03-04"] }))
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/public/registrations/${TOKEN}/series/s1/stop`)
    fireEvent.keyDown(dialog, { key: "Escape" })
    expect(props.onStopKeep).toHaveBeenCalled()
  })

  it("keeps the dialog open and says why when the stop fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline") }))
    const props = renderCard({ stopOpen: true })
    fireEvent.click(screen.getByRole("button", { name: "Arrêter et annuler mes prochaines dates" }))
    await waitFor(() => expect(within(screen.getByRole("alertdialog")).getByRole("alert")).toHaveTextContent("Connexion impossible"))
    expect(props.onStopped).not.toHaveBeenCalled()
  })
})

describe("series fixes after review", () => {
  it("blocks confirming while the preview is for another end, and gives focus back on « Revenir à la fin »", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)))
    render(<SeriesOfferPanel token={TOKEN} offer={offer} onClose={() => undefined} onCreated={() => undefined} />)
    expect(screen.getByRole("button", { name: "M'inscrire chaque mardi" })).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(screen.getByRole("button", { name: "Choisir une autre date de fin" }))
    fireEvent.keyDown(screen.getByLabelText("Dernière date"), { key: "Escape" })
    expect(screen.getByLabelText("Dernière date")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Revenir à la fin des créneaux" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Choisir une autre date de fin" })).toHaveFocus())
  })

  it("does not promise to cancel a date held outside this series", () => {
    renderCard({ stopOpen: true, seriesOf: (id) => (id === "r-2031-03-11" ? null : "s1") })
    expect(screen.getByRole("alertdialog")).toHaveTextContent("1 prochaine date sera annulée")
  })
})

describe("series asked without proof of the address (#1921)", () => {
  const preview = () => vi.stubGlobal("fetch", vi.fn(async () => json({ preview: { total: 3, free: 2, waiting: 0, full: 0, mine: 1 } })))

  it("opened from the email: says why, takes focus and scrolls to itself once", async () => {
    preview()
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(<SeriesOfferPanel token={TOKEN} offer={offer} arrival onClose={() => undefined} onCreated={() => undefined} />)
    expect(screen.getByRole("heading", { name: "Venir chaque mardi" })).toHaveFocus()
    expect(screen.getByText(/^Tu l'as demandé en t'inscrivant pour le mardi 4 mars/)).toBeInTheDocument()
    expect(scroll).toHaveBeenCalledTimes(1)
    await screen.findByText(/^3 dates :/)
  })

  it("never takes focus from someone already acting on the page", async () => {
    preview()
    render(<><button>ailleurs</button><SeriesOfferPanel token={TOKEN} offer={offer} arrival focusOnMount={false} onClose={() => undefined} onCreated={() => undefined} /></>)
    expect(screen.getByRole("heading", { name: "Venir chaque mardi" })).not.toHaveFocus()
    await screen.findByText(/^3 dates :/)
  })

  it("opened from its trigger: no intro line", async () => {
    preview()
    render(<SeriesOfferPanel token={TOKEN} offer={offer} onClose={() => undefined} onCreated={() => undefined} />)
    expect(screen.queryByText(/^Tu l'as demandé en t'inscrivant/)).toBeNull()
    await screen.findByText(/^3 dates :/)
  })

  it("the form's box says the series waits for a separate email", () => {
    const choice = { key: "rule1", shiftId: "s1", offer: { key: "rule1", weekdays: [2], everyWeeks: 1, monthWeeks: [], until: "2031-05-06" }, slot: { roleName: "Caisse", startTime: "17:00", endTime: "20:00" } }
    render(<SignupSeriesOption choices={[choice]} confirmByEmail checked={new Set()} onChange={() => undefined} />)
    expect(screen.getByRole("checkbox", { name: /Venir chaque mardi/ })).toHaveAccessibleDescription(/Tu la confirmeras depuis un email séparé/)
  })
})

describe("texts of a series in the catalogue (#648)", () => {
  it("the panel and the form's boxes write nothing outside it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ preview: { total: 3, free: 2, waiting: 0, full: 0, mine: 1 } })))
    const choice = (key: string) => ({ key, shiftId: "s1", offer: { key, weekdays: [2], everyWeeks: 1, monthWeeks: [], until: "2031-05-06" }, slot: { roleName: "Caisse", startTime: "17:00", endTime: "20:00" } })
    const Pseudo = textsIn(PSEUDO_LOCALE)
    const { container } = render(<Pseudo><SeriesOfferPanel token={TOKEN} offer={offer} arrival onClose={() => undefined} onCreated={() => undefined} /><SignupSeriesOption choices={[choice("a"), choice("b")]} checked={new Set()} onChange={() => undefined} /></Pseudo>)
    await waitFor(() => expect(container.textContent).toContain("3"))
    fireEvent.click(screen.getAllByRole("button")[0])
    expect(textsOutsideCatalogue([])).toEqual([])
  })
})

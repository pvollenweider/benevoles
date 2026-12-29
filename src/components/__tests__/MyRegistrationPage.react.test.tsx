/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, waitFor, cleanup, act, within } from "@/i18n/testing-render"

vi.mock("next/navigation", () => ({ useParams: () => ({ token: "tok-bar" }) }))

import MyRegistrationPage from "@/app/my/[token]/page"

// Withdrawal on the personal page (#534): the confirmation takes focus and gives it back, Escape
// closes it, the request keeps it open, the result is announced once and focus lands on a
// neighbouring card; a failure keeps the page and says under the card that nothing was withdrawn.

const shift = (label: string, startTime: string, endTime: string) => ({
  label, date: "2030-07-06T00:00:00.000Z", startTime, endTime,
})

const bar = { id: "r-bar", editToken: "tok-bar", status: "active", shift: shift("Bar", "10:00", "12:00") }
const accueil = { id: "r-accueil", editToken: "tok-accueil", status: "waiting", waitingPosition: 1, shift: shift("Accueil", "14:00", "16:00") }

function pageData(registrations: unknown[], extra: Record<string, unknown> = {}) {
  return {
    ...extra,
    event: { id: "e1", title: "Fête d'été", slug: "fete", ...((extra.event as object | undefined) ?? {}) },
    volunteer: { firstName: "Chloé", lastName: "Roy", email: "chloe@example.com" },
    registrations,
    orgHomeUrl: "https://org.example",
    eventUrl: "https://org.example/fete",
    confirmationHtml: null,
  }
}

const json = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

/** Stubs fetch: the page's GET answers `registrations`; DELETE answers with `del` (a promise, so a test can hold it). */
function stubFetch(registrations: unknown[], del: () => Promise<unknown>, extra: Record<string, unknown> = {}) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === "DELETE") return del()
    if (url === "/api/public/registrations/tok-bar") return Promise.resolve(json(pageData(registrations, extra)))
    return Promise.resolve(json({}))
  })
  vi.stubGlobal("fetch", fetchMock)
  return { deletes: () => fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE") }
}

function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

async function renderPage(registrations: unknown[], del: () => Promise<unknown> = () => Promise.resolve(json({ success: true })), extra: Record<string, unknown> = {}) {
  const calls = stubFetch(registrations, del, extra)
  render(<MyRegistrationPage />)
  await screen.findByRole("heading", { level: 1, name: "Mes inscriptions" })
  return calls
}

// The page's own status region (the push button and the link panel have theirs).
const pageStatus = () => document.getElementById("withdraw-status")!
const barTrigger = () => screen.getByRole("button", { name: "Annuler le créneau Bar, samedi 6 juillet 2030, de 10h à 12h" })
const accueilTrigger = () => screen.getByRole("button", { name: "Quitter la liste d'attente du créneau Accueil, samedi 6 juillet 2030, de 14h à 16h" })

/** Opens Bar's confirmation as a keyboard user does: focus on the trigger, then activate it. */
function openBar() {
  act(() => barTrigger().focus())
  fireEvent.click(barTrigger())
  return screen.getByRole("alertdialog", { name: "Confirmer l'annulation ?" })
}

/** Presses « Oui, annuler » with focus on it, as a keyboard user does. */
function confirmBar() {
  const confirm = screen.getByRole("button", { name: "Oui, annuler" })
  act(() => confirm.focus())
  fireEvent.click(confirm)
  return confirm
}

describe("MyRegistrationPage — withdrawal", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it("opens the confirmation next to its trigger, with focus on « Non, garder »", async () => {
    await renderPage([bar, accueil])
    const dialog = openBar()
    expect(barTrigger()).toBeInTheDocument()
    expect(barTrigger()).toHaveAttribute("aria-expanded", "true")
    expect(barTrigger()).toHaveAttribute("aria-controls", dialog.id)
    expect(dialog).toHaveAccessibleDescription("Tu veux annuler le créneau Bar du samedi 6 juillet 2030, de 10h à 12h ?")
    expect(screen.getByRole("button", { name: "Non, garder" })).toHaveFocus()
    // Pressed again while open: focus goes back into the confirmation, which stays open.
    act(() => barTrigger().focus())
    fireEvent.click(barTrigger())
    expect(screen.getByRole("button", { name: "Non, garder" })).toHaveFocus()
    // Closed, the trigger points to nothing.
    expect(accueilTrigger()).toHaveAttribute("aria-expanded", "false")
    expect(accueilTrigger()).not.toHaveAttribute("aria-controls")
  })

  it("closes with Escape or « Non, garder », focus back on the trigger", async () => {
    await renderPage([bar, accueil])
    openBar()
    fireEvent.keyDown(screen.getByRole("button", { name: "Non, garder" }), { key: "Escape" })
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(barTrigger()).toHaveFocus()
    expect(barTrigger()).toHaveAttribute("aria-expanded", "false")

    openBar()
    fireEvent.click(screen.getByRole("button", { name: "Non, garder" }))
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(barTrigger()).toHaveFocus()
  })

  it("has a labelled, described message field, reachable by Tab, that does not move the initial focus", async () => {
    await renderPage([bar, accueil])
    openBar()
    expect(screen.getByRole("button", { name: "Non, garder" })).toHaveFocus()
    const field = screen.getByLabelText(/^Un mot pour .+ \? \(facultatif\)$/)
    expect(field).toHaveAccessibleDescription(/Pas besoin de te justifier/)
    expect(field).toHaveAttribute("maxlength", "300")
    field.focus()
    expect(field).toHaveFocus()
  })

  it("sends the message typed in the field with the DELETE", async () => {
    const { deletes } = await renderPage([bar, accueil])
    openBar()
    fireEvent.change(screen.getByLabelText(/^Un mot pour .+ \? \(facultatif\)$/), { target: { value: "Paul peut me remplacer" } })
    confirmBar()
    const [, init] = deletes()[0]
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ message: "Paul peut me remplacer" })
  })

  it("sends one DELETE and keeps the confirmation, aria-disabled, while it runs", async () => {
    const held = deferred<unknown>()
    const { deletes } = await renderPage([bar, accueil], () => held.promise)
    openBar()
    const confirm = confirmBar()
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    expect(confirm).toHaveAttribute("aria-disabled", "true")
    expect(confirm).toHaveAttribute("aria-busy", "true")
    expect(confirm).toHaveAccessibleName("Oui, annuler")
    expect(confirm).toHaveFocus()
    expect(barTrigger()).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("button", { name: "Non, garder" })).toHaveAttribute("aria-disabled", "true")
    // The busy state is also shown in words, outside any live region (one announcement per action).
    const hint = screen.getByText("Envoi en cours…")
    expect(hint.closest("[role=status],[role=alert],[aria-live]")).toBeNull()
    fireEvent.click(confirm)
    fireEvent.click(screen.getByRole("button", { name: "Non, garder" }))
    fireEvent.keyDown(confirm, { key: "Escape" })
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    expect(deletes()).toHaveLength(1)
    expect(String(deletes()[0][0])).toBe("/api/public/registrations/tok-bar")
    await act(async () => held.resolve(json({ success: true })))
  })

  it("on success removes the card, announces the result and focuses the next card's trigger", async () => {
    await renderPage([bar, accueil])
    openBar()
    confirmBar()
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Annuler le créneau Bar, / })).toBeNull())
    expect(accueilTrigger()).toHaveFocus()
    await waitFor(() => expect(pageStatus()).toHaveTextContent("Créneau annulé : Bar, samedi 6 juillet 2030, de 10h à 12h."))
  })

  it("focuses the previous card's trigger when the last card of the list goes", async () => {
    await renderPage([accueil, bar])
    openBar()
    confirmBar()
    await waitFor(() => expect(accueilTrigger()).toHaveFocus())
  })

  it("after the last withdrawal shows the empty view, focuses its heading and still announces", async () => {
    await renderPage([bar])
    const status = pageStatus()
    expect(status).toHaveAttribute("role", "status")
    openBar()
    confirmBar()
    const title = await screen.findByRole("heading", { level: 1, name: "Toutes tes inscriptions ont été annulées" })
    expect(title).toHaveFocus()
    // Same region node across the switch of views, so its text is voiced.
    expect(pageStatus()).toBe(status)
    await waitFor(() => expect(status).toHaveTextContent("Créneau annulé : Bar, samedi 6 juillet 2030, de 10h à 12h."))
  })

  for (const [what, del, message] of [
    ["a server error", () => Promise.resolve(json({ error: "Erreur" }, 500)), "L'annulation n'a pas abouti : rien n'a été annulé. Réessaie dans un moment."],
    ["a network failure", () => Promise.reject(new TypeError("Failed to fetch")), "La connexion a échoué : l'annulation n'a peut-être pas été enregistrée. Recharge la page pour vérifier."],
  ] as const) {
    it(`on ${what} keeps the list, says so under the card and focuses the trigger`, async () => {
      await renderPage([bar, accueil], del)
      openBar()
      confirmBar()
      const alert = document.getElementById("withdraw-error-r-bar")!
      await waitFor(() => expect(alert).toHaveTextContent(message))
      expect(alert).toHaveAttribute("role", "alert")
      expect(screen.queryByText("Ce lien ne fonctionne pas")).toBeNull()
      expect(screen.getByRole("heading", { level: 1, name: "Mes inscriptions" })).toBeInTheDocument()
      expect(screen.queryByRole("alertdialog")).toBeNull()
      expect(barTrigger()).toHaveFocus()
      expect(barTrigger()).not.toHaveAttribute("aria-disabled")
      expect(barTrigger()).not.toHaveAttribute("aria-describedby")
      expect(pageStatus()).toHaveTextContent("")
      // Pressing the trigger again clears it.
      fireEvent.click(barTrigger())
      expect(alert).toHaveTextContent("")
    })
  }

  it("does not pull focus back when the user moved on during the request", async () => {
    const held = deferred<unknown>()
    await renderPage([bar, accueil], () => held.promise)
    openBar()
    confirmBar()
    const elsewhere = screen.getByRole("link", { name: "Retour à l'accueil" })
    act(() => elsewhere.focus())
    await act(async () => held.resolve(json({ success: true })))
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Annuler le créneau Bar, / })).toBeNull())
    expect(elsewhere).toHaveFocus()
    await waitFor(() => expect(pageStatus()).toHaveTextContent("Créneau annulé"))
  })

  it("does not pull focus back on a failure either, and still shows the message", async () => {
    const held = deferred<unknown>()
    await renderPage([bar, accueil], () => held.promise)
    openBar()
    confirmBar()
    const elsewhere = screen.getByRole("link", { name: "Retour à l'accueil" })
    act(() => elsewhere.focus())
    await act(async () => held.resolve(json({ error: "Trop de tentatives." }, 429)))
    await waitFor(() => expect(document.getElementById("withdraw-error-r-bar")).toHaveTextContent("Trop de tentatives : rien n'a été annulé."))
    expect(elsewhere).toHaveFocus()
  })

  it("uses no red-500 (below the contrast minimum), confirmation open", async () => {
    await renderPage([bar, accueil])
    openBar()
    expect(document.body.innerHTML).not.toMatch(/red-500/)
  })
})

// Signing up for more shifts (#988): a link after the shifts while a sign-up is possible, the link
// at the bottom gone then (same page), else named after where it goes.
describe("MyRegistrationPage — more shifts", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  const signUpUrl = "http://localhost:3000/fete?org=asso-a&groupe=abcd2345"
  const eventPageUrl = "http://localhost:3000/fete?org=asso-a"
  const noop = () => Promise.resolve(json({ success: true }))

  it("links to the sign-up page, group link and organisation kept, inside the shifts section, and drops the bottom link", async () => {
    await renderPage([bar, accueil], noop, { signUpUrl, eventPageUrl })
    const link = screen.getByRole("link", { name: "S'inscrire à d'autres créneaux" })
    expect(link).toHaveAttribute("href", signUpUrl)
    expect(screen.getByRole("region", { name: "Tous mes créneaux" })).toContainElement(link)
    expect(screen.queryByRole("link", { name: "Voir la page d'inscription" })).toBeNull()
    expect(screen.queryByRole("link", { name: "Retour à l'accueil" })).toBeNull()
  })

  it("without a sign-up possible, no sign-up link and the bottom link names the event page", async () => {
    await renderPage([bar], noop, { signUpUrl: null, eventPageUrl })
    expect(screen.queryByRole("link", { name: "S'inscrire à d'autres créneaux" })).toBeNull()
    expect(screen.getByRole("link", { name: "Voir la page d'inscription" })).toHaveAttribute("href", eventPageUrl)
  })

  it("once the event is not published, « Retour à l'accueil » goes to the organisation's home", async () => {
    await renderPage([bar], noop, { signUpUrl: null, eventPageUrl: null })
    expect(screen.getByRole("link", { name: "Retour à l'accueil" })).toHaveAttribute("href", "https://org.example")
  })

  it("after the last withdrawal, the empty view keeps the sign-up link", async () => {
    await renderPage([bar], noop, { signUpUrl, eventPageUrl })
    openBar()
    confirmBar()
    await screen.findByRole("heading", { level: 1, name: "Toutes tes inscriptions ont été annulées" })
    expect(screen.getByRole("link", { name: "S'inscrire à d'autres créneaux" })).toHaveAttribute("href", signUpUrl)
  })
})

// The per-event card (#961) keeps no whole-planning file with one confirmed shift: the link under
// that shift downloads the same file. The organisation page, which has no per-shift link, keeps it.
describe("MyRegistrationPage — calendar card download (#1429, lot C)", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it("has no whole-planning file with one confirmed shift, since « Ajouter à mon calendrier » does it", async () => {
    await renderPage([bar], undefined, {
      calendarFeed: {
        https: "https://asso.example/api/public/registrations/tok-bar/calendar.ics",
        webcal: "webcal://asso.example/api/public/registrations/tok-bar/calendar.ics",
      },
    })
    const card = screen.getByRole("region", { name: "Mon calendrier" })
    expect(within(card).queryByRole("link", { name: /Télécharger/ })).toBeNull()
    expect(screen.getByRole("link", { name: /Ajouter à mon calendrier/ })).toBeInTheDocument()
  })
})

// #1324: a page attached to a shift's poste is named with the shift's practical information,
// never inside the description list, and never twice on the personal page.
describe("MyRegistrationPage — pages to read before a shift (#1324)", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  const page = { title: "Tenir la caisse", url: "https://asso.example/fete/caisse" }

  it("shows the link after the <dl> of a shift card", async () => {
    await renderPage([{ ...bar, shift: { ...bar.shift, readBefore: [page] } }])
    const link = screen.getByRole("link", { name: "À lire avant ton créneau : Tenir la caisse" })
    expect(link).toHaveAttribute("href", page.url)
    expect(link.closest("dl")).toBeNull()
    expect(link).toHaveClass("text-blue-700", "underline", "py-1")
  })

  it("shows it in « Avant ta mission » for the next shift, and drops it from the event pages list", async () => {
    const soon = new Date(Date.now() + 7 * 86_400_000).toISOString()
    await renderPage(
      [{ ...bar, shift: { ...bar.shift, date: soon, readBefore: [page] } }],
      undefined,
      { event: { id: "e1", title: "Fête d'été", slug: "fete", pages: [page, { title: "Accès", url: "https://asso.example/fete/acces" }] } },
    )
    const brief = screen.getByRole("region", { name: "Avant ta mission" })
    expect(screen.getByRole("link", { name: "voir « Avant ta mission »" }).closest("p")).toHaveTextContent(/^Infos pratiques : voir « Avant ta mission »\.$/)
    expect(within(brief).getByRole("link", { name: "À lire avant ton créneau : Tenir la caisse" })).toHaveAttribute("href", page.url)
    // Once as « À lire avant ton créneau », not again under « Infos de l'événement ».
    expect(within(brief).getAllByRole("link", { name: /Tenir la caisse/ })).toHaveLength(1)
    expect(within(brief).getByRole("link", { name: "Accès" })).toBeInTheDocument()
  })
})

describe("MyRegistrationPage — arriving from the email of a series (#1921)", () => {
  afterEach(() => { window.history.replaceState(null, "", "/"); cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it("says once that there is nothing to confirm, cleans the address, and reads the page once", async () => {
    window.history.replaceState(null, "", "/my/tok-bar?serie=r-gone")
    await renderPage([bar, accueil])
    const text = "Cette série n'est plus proposée : la date est passée, l'inscription a été annulée ou les inscriptions sont fermées."
    // Shown on the page, and said by its status region a frame later.
    await waitFor(() => expect(pageStatus()).toHaveTextContent(text))
    expect(screen.getAllByText(text)).toHaveLength(2)
    expect(window.location.search).toBe("")
    // Later renders neither load the page again nor repeat the arrival.
    openBar()
    fireEvent.click(screen.getByRole("button", { name: "Non, garder" }))
    const reads = vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/public/registrations/tok-bar")
    expect(reads).toHaveLength(1)
  })
})

// #1556: a browser that refuses site storage used to turn a loaded page into the error screen.
describe("MyRegistrationPage — browser storage refused", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it("shows the registrations when the token cannot be remembered on the device", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("refused", "SecurityError") })
    await renderPage([bar])
    expect(setItem).toHaveBeenCalled()
    expect(barTrigger()).toBeInTheDocument()
    expect(screen.queryByText("Une erreur est survenue. Réessaie.")).toBeNull()
  })
})

describe("MyRegistrationPage — a date of a series with an earlier deadline", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("shows the deadline under the date, and describes its button with it", async () => {
    const day = "2031-03-04"
    await renderPage(
      [{ ...bar, seriesId: "s1", selfCancel: { allowed: true, deadline: "2031-03-02T09:00:00.000Z" }, shift: { ...bar.shift, date: `${day}T00:00:00.000Z` } }],
      undefined,
      { timeZone: "Europe/Zurich", series: [{
        id: "s1", pattern: { weekdays: [2], everyWeeks: 1, monthWeeks: [] }, roleName: "Bar", startTime: "10:00", endTime: "12:00", untilDay: "2031-05-06", reminder: "none", remindersOff: false, eveUnavailable: false,
        dates: [{ day, past: false, outcome: "registered", registration: { id: "r-bar", status: "active", volunteerIsMine: true, selfCancel: { allowed: true, deadline: "2031-03-02T09:00:00.000Z" } } }],
      }] },
    )
    // Inside the folded list of dates.
    const trigger = screen.getByRole("button", { name: /^Annuler le créneau Bar, mardi 4 mars 2031, de 10h à 12h$/, hidden: true })
    expect(trigger).toHaveAccessibleDescription("Tu peux annuler toi-même jusqu'au dimanche 2 mars à 10:00.")
    expect(screen.getAllByText(/^Tu peux annuler toi-même/)).toHaveLength(1)
  })
})

describe("MyRegistrationPage — the link of a cancelled registration", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  const activity = (id: string, roleName: string) => ({ id, pattern: { weekdays: [2], everyWeeks: 1, monthWeeks: [] }, roleName, startTime: "17:00", endTime: "20:00", untilDay: "2031-06-30" })
  async function open(stoppable: unknown, stop: () => Promise<unknown> = () => Promise.resolve(json({ cancelled: 0, kept: [] }))) {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => init?.method === "POST"
      ? stop()
      : Promise.resolve(json({ error: "Inscription introuvable ou déjà annulée.", stoppable }, 404)))
    vi.stubGlobal("fetch", fetchMock)
    render(<MyRegistrationPage />)
    await screen.findByRole("heading", { level: 1, name: "Ce lien ne fonctionne pas" })
    return fetchMock
  }
  const trigger = (role: string) => screen.getByRole("button", { name: new RegExp(`^Ne plus venir chaque mardi ?\\(${role}`) })
  const openStop = (role: string) => { act(() => trigger(role).focus()); fireEvent.click(trigger(role)) }

  it("shows no activity for any other link", async () => {
    await open(undefined)
    expect(screen.queryByRole("article")).toBeNull()
    expect(screen.queryByRole("button", { name: /Ne plus venir/ })).toBeNull()
    expect(screen.getByRole("button", { name: "Recevoir un nouveau lien" })).toBeInTheDocument()
  })

  it("stops the activity through the link, says it once and shows it, the focus on what is left", async () => {
    const fetchMock = await open([activity("s1", "Caisse"), activity("s2", "Bar")])
    openStop("Caisse")
    const dialog = screen.getByRole("alertdialog", { name: /^Ne plus venir chaque mardi ?\(Caisse, de 17h à 20h\) \?$/ })
    expect(dialog).toHaveAccessibleDescription("Plus aucune date de la série ne sera ajoutée.")
    expect(within(dialog).getByRole("button", { name: "Garder la série" })).toHaveFocus()
    fireEvent.click(within(dialog).getByRole("button", { name: "Arrêter la série" }))
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Chaque mardi · Bar, de 17h à 20h" })).toHaveFocus())
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => url)).toEqual(["/api/public/registrations/tok-bar/series/s1/stop"])
    await waitFor(() => expect(screen.getAllByRole("status").map((e) => e.textContent)).toContain("Série arrêtée."))
    expect(screen.getAllByText("Série arrêtée.")).toHaveLength(2)

    openStop("Bar")
    fireEvent.click(screen.getByRole("button", { name: "Arrêter la série" }))
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Ce lien ne fonctionne pas" })).toHaveFocus())
    expect(screen.queryByRole("article")).toBeNull()
  })

  it("« Garder la série » and Escape give the focus back to the button", async () => {
    await open([activity("s1", "Caisse")])
    openStop("Caisse")
    fireEvent.click(screen.getByRole("button", { name: "Garder la série" }))
    expect(trigger("Caisse")).toHaveFocus()
    openStop("Caisse")
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" })
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(trigger("Caisse")).toHaveFocus()
  })

  it("a refused stop keeps the activity and never says it is already over", async () => {
    await open([activity("s1", "Caisse")], () => Promise.resolve(json({ error: "Inscription introuvable ou déjà annulée." }, 404)))
    openStop("Caisse")
    fireEvent.click(screen.getByRole("button", { name: "Arrêter la série" }))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("La série n'a pas pu être arrêtée. Réessaie."))
    expect(screen.getByRole("article")).toBeInTheDocument()
  })

  it("two stops on their way at once: none comes back", async () => {
    const answers = [deferred<unknown>(), deferred<unknown>()]
    let n = 0
    await open([activity("s1", "Caisse"), activity("s2", "Bar")], () => answers[n++].promise)
    for (const role of ["Caisse", "Bar"]) {
      openStop(role)
      fireEvent.click(screen.getByRole("button", { name: "Arrêter la série" }))
    }
    await act(async () => answers[0].resolve(json({ cancelled: 0, kept: [] })))
    expect(screen.getAllByRole("article")).toHaveLength(1)
    await act(async () => answers[1].resolve(json({ cancelled: 0, kept: [] })))
    expect(screen.queryByRole("article")).toBeNull()
  })

  it("leaves the focus in the address being typed", async () => {
    const answer = deferred<unknown>()
    await open([activity("s1", "Caisse")], () => answer.promise)
    openStop("Caisse")
    fireEvent.click(screen.getByRole("button", { name: "Arrêter la série" }))
    const email = screen.getByRole("textbox", { name: /Adresse email/ })
    act(() => email.focus())
    await act(async () => answer.resolve(json({ cancelled: 0, kept: [] })))
    expect(screen.queryByRole("article")).toBeNull()
    expect(email).toHaveFocus()
  })
})

describe("MyRegistrationPage — the cards of a series", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  const day = "2031-03-04"
  const held = { ...bar, seriesId: "s1", selfCancel: { allowed: true, deadline: null }, shift: { ...bar.shift, date: `${day}T00:00:00.000Z` } }
  const series = (id: string) => ({
    id, pattern: { weekdays: [2], everyWeeks: 1, monthWeeks: [] }, roleName: "Bar", startTime: "10:00", endTime: "12:00", untilDay: "2031-05-06", reminder: "none", remindersOff: false, eveUnavailable: false,
    dates: [{ day, past: false, outcome: "registered", reason: null, registration: { id: "r-bar", status: "active", waitingPosition: null, volunteerIsMine: true, selfCancel: { allowed: true, deadline: null } } }],
  })
  const stopIt = () => {
    fireEvent.click(screen.getByRole("button", { name: /^Ne plus venir chaque mardi/ }))
    fireEvent.click(screen.getByRole("button", { name: "Arrêter et annuler mes prochaines dates" }))
  }
  /** The page's data before and after the stop; the stop answers with `stop`. */
  async function renderSeries(stop: () => Promise<unknown>, seriesId = "s1") {
    let stopped = false
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === "POST" && url.endsWith("/stop")) return stop().then((r) => { stopped = (r as { ok: boolean }).ok; return r })
      if (url === "/api/public/registrations/tok-bar") return Promise.resolve(stopped ? json({ error: "Inscription introuvable ou déjà annulée." }, 404) : json(pageData([{ ...held, seriesId }], { timeZone: "Europe/Zurich", series: [series("s1")] })))
      return Promise.resolve(json({}))
    }))
    render(<MyRegistrationPage />)
    await screen.findByRole("heading", { level: 1, name: "Mes inscriptions" })
  }

  it("stopping the last series gives focus to the title of the empty page", async () => {
    await renderSeries(() => Promise.resolve(json({ cancelled: 1, kept: [] })))
    stopIt()
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Toutes tes inscriptions ont été annulées" })).toHaveFocus())
  })

  it("goes on through a registration still held when the stop cancelled the page's own", async () => {
    const other = { ...accueil, status: "active", seriesId: null, shift: { ...accueil.shift, date: `${day}T00:00:00.000Z` } }
    let stopped = false
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === "POST" && url.endsWith("/stop")) { stopped = true; return Promise.resolve(json({ cancelled: 1, kept: [] })) }
      if (stopped && url.includes("/tok-bar")) return Promise.resolve(json({ error: "Inscription introuvable ou déjà annulée." }, 404))
      if (url === "/api/public/registrations/tok-bar") return Promise.resolve(json(pageData([held, other], { timeZone: "Europe/Zurich", series: [series("s1")] })))
      if (url === "/api/public/registrations/tok-accueil") return Promise.resolve(json(pageData([other], { timeZone: "Europe/Zurich", series: [] })))
      return Promise.resolve(json({}))
    })
    vi.stubGlobal("fetch", fetchMock)
    render(<MyRegistrationPage />)
    await screen.findByRole("heading", { level: 1, name: "Mes inscriptions" })
    stopIt()
    await waitFor(() => expect(document.getElementById("series-card-s1")).toBeNull())
    expect(screen.getByRole("button", { name: /^Annuler le créneau Accueil, / })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Mes inscriptions" })).toHaveFocus())
    const after = fetchMock.mock.calls.map(([url]) => url)
    expect(after.slice(after.findIndex((u) => u.endsWith("/stop")) + 1).filter((u) => u.includes("/tok-bar"))).toEqual([])
    // The event page recognises the person through the same link.
    expect(localStorage.getItem("benevoles_token_fete")).toBe("tok-accueil")
  })

  it("a date withdrawn through the page's own link shows cancelled in its series", async () => {
    let gone = false
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === "DELETE") { gone = true; return Promise.resolve(json({ success: true })) }
      if (url === "/api/public/registrations/tok-bar") return Promise.resolve(gone ? json({ error: "x" }, 404) : json(pageData([held], { timeZone: "Europe/Zurich", series: [series("s1")] })))
      return Promise.resolve(json({}))
    }))
    render(<MyRegistrationPage />)
    await screen.findByRole("heading", { level: 1, name: "Mes inscriptions" })
    fireEvent.click(screen.getByRole("button", { name: /^Annuler le créneau Bar/, hidden: true }))
    fireEvent.click(screen.getByRole("button", { name: "Oui, annuler", hidden: true }))
    expect(await screen.findByText("Annulée")).toBeInTheDocument()
    expect(screen.queryByText("Place confirmée")).toBeNull()
    // The cancelled link only stops the activity: what it can no longer do is not offered.
    expect(screen.getByRole("button", { name: /^Ne plus venir chaque mardi/ })).toBeInTheDocument()
    expect(screen.queryByRole("group", { name: /Rappels/ })).toBeNull()
    expect(screen.queryByRole("button", { name: /Passer la série/ })).toBeNull()
  })

  it("a reload asked before a withdrawal never brings the withdrawn card back", async () => {
    const other = { ...accueil, status: "active", seriesId: null, shift: { ...accueil.shift, date: `${day}T00:00:00.000Z` } }
    const third = { ...other, id: "r-tri", editToken: "tok-tri", shift: { ...other.shift, label: "Tri" } }
    const slow = deferred<unknown>()
    let reads = 0
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === "DELETE") return Promise.resolve(json({ success: true }))
      if (/registrations\/tok-(bar|accueil|tri)$/.test(url)) {
        reads++
        if (reads === 1) return Promise.resolve(json(pageData([held, other, third], { timeZone: "Europe/Zurich", series: [series("s1")] })))
        return reads === 2 ? slow.promise : Promise.resolve(json(pageData([third], { timeZone: "Europe/Zurich", series: [] })))
      }
      return Promise.resolve(json({}))
    }))
    render(<MyRegistrationPage />)
    await screen.findByRole("heading", { level: 1, name: "Mes inscriptions" })
    for (const name of [/^Annuler le créneau Bar/, /^Annuler le créneau Accueil, /]) {
      fireEvent.click(screen.getByRole("button", { name, hidden: true }))
      fireEvent.click(screen.getByRole("button", { name: "Oui, annuler", hidden: true }))
      await waitFor(() => expect(screen.queryByRole("button", { name, hidden: true })).toBeNull())
    }
    await act(async () => slow.resolve(json(pageData([other, third], { timeZone: "Europe/Zurich", series: [] }))))
    expect(screen.queryByRole("button", { name: /^Annuler le créneau Accueil, / })).toBeNull()
    expect(screen.getByRole("button", { name: /^Annuler le créneau Tri, / })).toBeInTheDocument()
  })

  it("a stop that failed is no longer said once the confirmation opens again", async () => {
    await renderSeries(() => Promise.resolve(json({}, 500)))
    stopIt()
    await screen.findByText("La série n'a pas pu être arrêtée. Réessaie.")
    fireEvent.click(screen.getByRole("button", { name: "Garder la série" }))
    fireEvent.click(screen.getByRole("button", { name: /^Ne plus venir chaque mardi/ }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    expect(screen.queryByText("La série n'a pas pu être arrêtée. Réessaie.")).toBeNull()
  })

  it("a date kept from a stopped series and followed again shows once", async () => {
    await renderSeries(() => Promise.resolve(json({})), "stopped-before")
    expect(document.querySelectorAll("#series-card-s1")).toHaveLength(1)
    expect(screen.getAllByRole("button", { name: /^Annuler le créneau Bar/, hidden: true })).toHaveLength(1)
  })
})

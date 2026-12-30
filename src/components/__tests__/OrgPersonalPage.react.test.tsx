/**
 * @vitest-environment jsdom
 */
import { messagesFor } from "@/i18n/messages"
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { act, render, screen, fireEvent, waitFor, cleanup, within } from "@/i18n/testing-render"

import OrgPersonalPage from "@/components/public/OrgPersonalPage"
import { textsOf } from "@/i18n/testing"
import type { OrgPageData, OrgPageRegistration } from "@/lib/org-personal-page"

const calendarText = textsOf("calendar")

const reg = (over: Partial<OrgPageRegistration> & { id: string; status: string; date: string; title: string }): OrgPageRegistration => ({
  id: over.id,
  status: over.status,
  outsideVolunteering: over.outsideVolunteering ?? false,
  statusClass: over.statusClass ?? "bg-green-100 text-green-700",
  waitingPosition: over.waitingPosition ?? null,
  waitingExpiresAt: over.waitingExpiresAt ?? null,
  selfCancel: over.selfCancel ?? { allowed: true, deadline: null },
  shift: {
    id: `s-${over.id}`,
    roleName: "Bar",
    label: "Bar",
    date: `${over.date}T00:00:00.000Z`,
    startTime: "10:00",
    endTime: "12:00",
  },
  event: { id: `e-${over.id}`, title: over.title, slug: `fete`, publicStatus: "published", kind: "benevolat" },
})

const base: OrgPageData = {
  volunteer: { firstName: "Léa", lastName: "M", email: "lea@example.ch" },
  organization: { name: "Asso", slug: "asso", kind: "benevolat" },
  timeZone: "Europe/Zurich",
  nextId: "r1",
  registrations: [
    reg({ id: "r1", status: "active", date: "2031-05-02", title: "Fête" }),
    reg({ id: "r2", status: "waiting", date: "2031-05-03", title: "Café" }),
  ],
  orgHomeUrl: "https://asso.example",
  contactEmail: "contact@example.ch",
  calendarFeed: null,
  absences: [],
  hasSeries: true,
  today: "2031-04-01",
}

const json = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

function stubFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)))
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

const confirmButton = () => screen.getByRole("button", { name: "Oui, annuler" })
const keepButton = () => screen.getByRole("button", { name: "Non, garder" })

describe("OrgPersonalPage", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it("has one h1, the scope sentence once, a real list and status in words", () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(screen.getByRole("heading", { level: 1, name: "Toutes mes inscriptions" })).toBeInTheDocument()
    expect(screen.getAllByText("Ce lien personnel permet de voir, modifier et annuler toutes tes inscriptions chez Asso.")).toHaveLength(1)
    expect(within(screen.getAllByRole("list")[0]).getAllByRole("listitem")).toHaveLength(2)
    expect(screen.getAllByText("Confirmé").length).toBeGreaterThan(0)
    expect(screen.getByText("Liste d'attente")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Ton prochain créneau" })).toBeInTheDocument()
  })

  it("puts the list dates in h3, keeps the next card's date a paragraph, and adds the year when it differs", () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    const dates = screen.getAllByRole("heading", { level: 3, name: "Vendredi 2 mai 2031, de 10h à 12h" })
    expect(dates).toHaveLength(1)
    // The next-shift preview keeps <p>: the same date is there, but not as a heading.
    expect(screen.getAllByText(/^Vendredi 2 mai 2031/)).toHaveLength(2)
  })

  it("tells the person which place is held outside volunteering (#1929), and says nothing otherwise", () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    expect(screen.queryByText(/comptées comme du bénévolat/)).toBeNull()
    cleanup()
    render(<OrgPersonalPage token="tok" data={{ ...base, nextId: null, registrations: [reg({ id: "r1", status: "active", date: "2031-05-02", title: "Fête", outsideVolunteering: true })] }} />)
    // In the next-shift card and in the list, like the status.
    expect(screen.getAllByText("Ces heures ne sont pas comptées comme du bénévolat.")).toHaveLength(2)
  })

  it("names each cancel button and event link with the spoken date and time, and the event", () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    const button = screen.getByRole("button", { name: /Annuler le créneau Bar, vendredi 2 mai 2031, de 10h à 12h, pour Fête/ })
    expect(button).toBeInTheDocument()
    expect(button.getAttribute("aria-label")).not.toMatch(/[·–—]/)
    const link = screen.getAllByRole("link", { name: /Voir l'événement.*Fête.*vendredi 2 mai 2031.*de 10h à 12h/ })[0]
    expect(link).toHaveAttribute("href", "/mes-inscriptions/tok/evenement/e-r1")
  })

  it("links the cancel trigger to the deadline with aria-describedby", () => {
    const withDeadline: OrgPageData = {
      ...base,
      nextId: null,
      registrations: [reg({ id: "r1", status: "active", date: "2031-05-02", title: "Fête", selfCancel: { allowed: true, deadline: "2031-05-01T10:00:00.000Z" } })],
    }
    render(<OrgPersonalPage token="tok" data={withDeadline} />)
    const trigger = screen.getByRole("button", { name: /Annuler le créneau Bar/ })
    const deadline = document.getElementById("org-cancel-until-r1-until")
    expect(deadline).not.toBeNull()
    expect(trigger).toHaveAttribute("aria-describedby", "org-cancel-until-r1-until")
    expect(deadline).toHaveTextContent(/Tu peux annuler toi-même jusqu'au/)
  })

  it("opens a confirmation that says the shift, date, spoken time and event in one sentence", () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar.*Fête/ }))
    const dialog = screen.getByRole("alertdialog", { name: "Confirmer l'annulation ?" })
    expect(dialog).toHaveTextContent("Tu veux annuler le créneau Bar du vendredi 2 mai 2031, de 10h à 12h, pour Fête ?")
  })

  it("says that a night shift ends the next day, from the heading to the result", async () => {
    stubFetch(() => json({ success: true }))
    const night = reg({ id: "r1", status: "active", date: "2031-05-02", title: "Fête" })
    night.shift = { ...night.shift, startTime: "22:00", endTime: "02:00" }
    render(<OrgPersonalPage token="tok" data={{ ...base, nextId: null, registrations: [night] }} />)
    expect(screen.getByRole("heading", { level: 3, name: "Vendredi 2 mai 2031, de 22h à 2h le lendemain" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Annuler le créneau Bar, vendredi 2 mai 2031, de 22h à 2h le lendemain, pour Fête" }))
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Tu veux annuler le créneau Bar du vendredi 2 mai 2031, de 22h à 2h le lendemain, pour Fête ?")
    fireEvent.click(confirmButton())
    await waitFor(() => expect(screen.getAllByText("Créneau annulé : Bar, vendredi 2 mai 2031, de 22h à 2h le lendemain, pour Fête.").length).toBeGreaterThan(0))
  })

  // The page lists events of both kinds (#2049).
  it("says a refused withdrawal with the words of each event", async () => {
    stubFetch(() => json({ error: "x", reason: "deadline" }, 409))
    const course = reg({ id: "r2", status: "active", date: "2031-05-03", title: "Yoga" })
    course.event.kind = "activite"
    render(<OrgPersonalPage token="tok" data={{ ...base, nextId: null, registrations: [base.registrations[0], course] }} activityWithdrawal={messagesFor("fr", "activite").withdrawal} />)
    for (const [title, end] of [["Yoga", "Préviens directement Asso."], ["Fête", "Préviens directement l'équipe ou le responsable du poste."]]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`Annuler le créneau Bar.*${title}`) }))
      fireEvent.click(confirmButton())
      await waitFor(() => expect(screen.getAllByText((text) => text.startsWith("Le délai pour annuler toi-même") && text.endsWith(end)).length).toBeGreaterThan(0))
    }
  })

  it("opens a confirmation with « Non, garder » focused, Escape returns to the trigger", async () => {
    render(<OrgPersonalPage token="tok" data={base} />)
    const trigger = screen.getByRole("button", { name: /Annuler le créneau Bar.*Fête/ })
    fireEvent.click(trigger)
    expect(screen.getByRole("alertdialog", { name: "Confirmer l'annulation ?" })).toBeInTheDocument()
    expect(keepButton()).toHaveFocus()
    fireEvent.keyDown(keepButton(), { key: "Escape" })
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("cancels through the API, removes the shift, announces it with the event and moves focus to the next item's trigger", async () => {
    const fetchMock = stubFetch((url, init) => {
      if (init?.method === "DELETE") return json({ success: true })
      return json({})
    })
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar.*Fête/ }))
    fireEvent.click(confirmButton())
    await waitFor(() => expect(screen.queryByText("Confirmé")).not.toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledWith("/api/public/mes-inscriptions/tok", expect.objectContaining({
      method: "DELETE",
      body: JSON.stringify({ registrationId: "r1" }),
    }))
    await waitFor(() => expect(screen.getAllByText(/Créneau annulé.*pour Fête/).length).toBeGreaterThan(0))
    // The visible answer takes the removed card's place; the status region carries the same words.
    expect(screen.getByText(/Créneau annulé.*pour Fête/, { selector: "li" })).toBeInTheDocument()
    // The waitlist entry next to it now receives the focus, not <body>.
    await waitFor(() => expect(screen.getByRole("button", { name: /Quitter la liste d'attente.*Café/ })).toHaveFocus())
  })

  it("shows a refusal in place, focuses its group after the 409, and keeps the shift", async () => {
    stubFetch((url, init) => init?.method === "DELETE" ? json({ error: "x", code: "cancel_closed", reason: "deadline" }, 409) : json({}))
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(confirmButton())
    await waitFor(() => expect(screen.getByText(/^Le délai pour annuler toi-même ce créneau est passé : rien n'a été annulé\./)).toBeInTheDocument())
    await waitFor(() => expect(document.getElementById("org-cancel-closed-r1")).toHaveFocus())
    expect(screen.getAllByText("Confirmé").length).toBeGreaterThan(0)
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("a failed withdrawal is shown and voiced once under its card, focus back on the button, and goes with the next try", async () => {
    stubFetch((url, init) => init?.method === "DELETE" ? json({ error: "x" }, 500) : json({}))
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(confirmButton())
    const text = "L'annulation n'a pas abouti : rien n'a été annulé. Réessaie dans un moment."
    const said = await screen.findByText(text)
    expect(said).toHaveAttribute("role", "alert")
    expect(said).not.toHaveClass("sr-only")
    expect(document.getElementById("org-registration-r1")).toContainElement(said)
    expect(document.getElementById("org-status")).toBeEmptyDOMElement()
    expect(screen.getByRole("button", { name: /Annuler le créneau Bar/ })).toHaveFocus()
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    expect(screen.queryByText(text)).toBeNull()
  })

  it("a failed withdrawal's message goes once the link is renewed: its button is gone too", async () => {
    stubFetch((url, init) => init?.method === "DELETE" ? json({ error: "x" }, 500) : json({ ok: true }))
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(confirmButton())
    await screen.findByText(/^L'annulation n'a pas abouti/)
    fireEvent.click(screen.getByRole("button", { name: "Renouveler mon lien" }))
    await screen.findByText(/^Ton lien a été renouvelé :/)
    expect(screen.queryByText(/^L'annulation n'a pas abouti/)).toBeNull()
  })

  it("the highlighted card stops saying « Tu peux annuler » once the server refused", async () => {
    stubFetch((url, init) => init?.method === "DELETE" ? json({ error: "x", code: "cancel_closed", reason: "deadline" }, 409) : json({}))
    render(<OrgPersonalPage token="tok" data={{ ...base, registrations: [reg({ id: "r1", status: "active", date: "2031-05-02", title: "Fête", selfCancel: { allowed: true, deadline: "2031-05-01T08:00:00.000Z" } })] }} />)
    expect(screen.getAllByText(/^Tu peux annuler toi-même/)).toHaveLength(2)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(confirmButton())
    await waitFor(() => expect(document.getElementById("org-cancel-closed-r1")).toHaveFocus())
    expect(screen.queryByText(/^Tu peux annuler toi-même/)).toBeNull()
  })

  it("does not duplicate ids when the next shift is already closed: the preview leaves the closed group to the list", () => {
    const closedNext: OrgPageData = {
      ...base,
      registrations: [reg({ id: "r1", status: "active", date: "2031-05-02", title: "Fête", selfCancel: { allowed: false, reason: "deadline" } })],
    }
    render(<OrgPersonalPage token="tok" data={closedNext} />)
    expect(document.querySelectorAll("#org-cancel-closed-r1")).toHaveLength(1)
    expect(document.querySelectorAll("#org-view-r1")).toHaveLength(1)
    expect(document.querySelectorAll("#org-view-r1-next")).toHaveLength(1)
    expect(screen.getByText("Si tu ne peux pas venir, préviens directement :")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "contact@example.ch" })).toHaveAttribute("href", "mailto:contact@example.ch")
  })

  it("shows the offer deadline under an offered place", () => {
    const offered: OrgPageData = {
      ...base,
      nextId: null,
      registrations: [reg({ id: "r1", status: "offered", date: "2031-05-02", title: "Fête", waitingExpiresAt: "2031-05-01T10:00:00.000Z" })],
    }
    render(<OrgPersonalPage token="tok" data={offered} />)
    expect(screen.getByText(/Confirme avant/)).toBeInTheDocument()
  })

  it("shows a useful empty state after the last cancellation, with the organisation's page", async () => {
    stubFetch((url, init) => init?.method === "DELETE" ? json({ success: true }) : json({}))
    const only: OrgPageData = { ...base, nextId: "r1", registrations: [base.registrations[0]] }
    render(<OrgPersonalPage token="tok" data={only} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(confirmButton())
    await waitFor(() => expect(screen.getByRole("heading", { name: "Aucun créneau à venir" })).toBeInTheDocument())
    expect(screen.getByRole("link", { name: "Voir les événements" })).toHaveAttribute("href", "https://asso.example")
    await waitFor(() => expect(screen.getByRole("heading", { name: "Aucun créneau à venir" })).toHaveFocus())
  })

  it("renews without showing the new link, then disables the actions", async () => {
    const message = "Ton lien a été renouvelé : un email avec le nouveau lien vient de partir. L'ancien lien ne fonctionne plus."
    stubFetch((url, init) => init?.method === "POST" ? json({ ok: true, message }) : json({}))
    render(<OrgPersonalPage token="tok" data={base} />)
    expect(screen.getByRole("link", { name: "Indiquer une absence" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Renouveler mon lien" }))
    await waitFor(() => expect(screen.getAllByText(message).length).toBeGreaterThan(0))
    expect(screen.queryByRole("button", { name: /Annuler le créneau/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/new-token/)).not.toBeInTheDocument()
    // The way to the absences goes too: the section has no action left (#1923).
    expect(screen.queryByRole("link", { name: "Indiquer une absence" })).not.toBeInTheDocument()
  })

  it("shows one organisation calendar card, subscribed to the organisation feed and with the duplicate warning", () => {
    const feed = {
      https: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
      webcal: "webcal://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
      download: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics?download=1",
    }
    const withFeed: OrgPageData = {
      ...base,
      calendarFeed: feed,
      registrations: [
        reg({ id: "r1", status: "active", date: "2031-05-02", title: "Fête" }),
        reg({ id: "r2", status: "active", date: "2031-05-03", title: "Café" }),
      ],
    }
    render(<OrgPersonalPage token="tok" data={withFeed} />)
    const card = screen.getByRole("region", { name: "Mon calendrier" })
    expect(within(card).getByText(/tous tes créneaux confirmés chez Asso/)).toBeInTheDocument()
    expect(within(card).getByText(/Retire cet ancien abonnement/)).toBeInTheDocument()
    // Two paragraphs: the subscription, then the duplicate warning.
    for (const paragraph of [calendarText("intro.organization", { organization: "Asso" }), calendarText("intro.duplicate")]) {
      expect(within(card).getByText(paragraph)).toHaveClass("text-sm", "text-gray-700")
    }
    expect(within(card).getByRole("link", { name: "S'abonner avec l'agenda de cet appareil" })).toHaveAttribute("href", feed.webcal)
    expect(within(card).getByRole("link", { name: /Télécharger/ })).toHaveAttribute("href", feed.download)
    // The subscription address, not the organisation link, is the text to copy.
    expect(within(card).getByText(feed.https).tagName).toBe("SPAN")
  })

  it("keeps the one-off planning file with exactly one confirmed shift, since the organisation page has no per-shift link", () => {
    const feed = {
      https: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
      webcal: "webcal://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
      download: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics?download=1",
    }
    render(<OrgPersonalPage token="tok" data={{ ...base, calendarFeed: feed, registrations: [base.registrations[0]] }} />)
    const card = screen.getByRole("region", { name: "Mon calendrier" })
    expect(within(card).getByRole("link", { name: "Télécharger tout mon planning (fichier pour agenda)" })).toHaveAttribute("href", feed.download)
  })

  it("removes the calendar card after a renewal, and says in the visible notice and the live region that the agenda must be subscribed again", async () => {
    stubFetch((url, init) => init?.method === "POST" ? json({ ok: true }) : json({}))
    const withFeed: OrgPageData = {
      ...base,
      calendarFeed: {
        https: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
        webcal: "webcal://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
        download: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics?download=1",
      },
    }
    render(<OrgPersonalPage token="tok" data={withFeed} />)
    expect(screen.getByRole("region", { name: "Mon calendrier" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Renouveler mon lien" }))
    await waitFor(() => expect(screen.queryByRole("region", { name: "Mon calendrier" })).not.toBeInTheDocument())
    // The blue notice and the renewal status region both carry the sentence.
    const mentions = await waitFor(() => {
      const found = screen.getAllByText(calendarText("renewed"), { exact: false })
      expect(found).toHaveLength(2)
      return found
    })
    expect(mentions.filter((el) => el.getAttribute("role") === "status")).toHaveLength(1)
  })

  it("does not mention the calendar subscription after a renewal when no calendar card was shown", async () => {
    stubFetch((url, init) => init?.method === "POST" ? json({ ok: true }) : json({}))
    const withoutConfirmed: OrgPageData = {
      ...base,
      nextId: null,
      registrations: [base.registrations[1]],
      calendarFeed: {
        https: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
        webcal: "webcal://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
        download: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics?download=1",
      },
    }
    render(<OrgPersonalPage token="tok" data={withoutConfirmed} />)
    expect(screen.queryByRole("region", { name: "Mon calendrier" })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Renouveler mon lien" }))
    await waitFor(() => expect(screen.getByText(/^Ton lien a été renouvelé :/)).toBeInTheDocument())
    expect(screen.queryByText(calendarText("renewed"), { exact: false })).not.toBeInTheDocument()
  })

  it("copies the organisation subscription address, with the same visible and announced feedback", async () => {
    const feed = {
      https: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
      webcal: "webcal://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics",
      download: "https://asso.example/api/public/mes-inscriptions/feed-token/calendar.ics?download=1",
    }
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true, writable: true })
    try {
      render(<OrgPersonalPage token="tok" data={{ ...base, calendarFeed: feed }} />)
      const card = screen.getByRole("region", { name: "Mon calendrier" })
      fireEvent.click(within(card).getByRole("button", { name: "Copier l'adresse de l'abonnement" }))
      await waitFor(() => expect(within(card).getByRole("status")).toHaveTextContent(calendarText("online.copied")))
      expect(writeText).toHaveBeenCalledWith(feed.https)
    } finally {
      Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true, writable: true })
    }
  })

  /** A DELETE and a POST answered by hand. */
  function pendingRequests() {
    const answers: Record<string, (response: unknown) => void> = {}
    const fetchMock = stubFetch((_url, init) => new Promise((resolve) => { answers[init?.method ?? "GET"] = resolve }))
    return { answers, fetchMock }
  }

  describe("where the focus goes once the link is renewed", () => {
    const calendarFeed = { https: "https://asso.example/f/calendar.ics", webcal: "webcal://asso.example/f/calendar.ics", download: "https://asso.example/f/calendar.ics?download=1" }
    async function renewWhileOn(target: () => HTMLElement) {
      const { answers } = pendingRequests()
      render(<OrgPersonalPage token="tok" data={{ ...base, calendarFeed }} />)
      fireEvent.click(screen.getByRole("button", { name: "Renouveler mon lien" }))
      const held = target()
      held.focus()
      expect(held).toHaveFocus()
      answers.POST(json({ ok: true }))
      await screen.findByText(/^Ton lien a été renouvelé :/)
      return held
    }

    it.each<[string, () => HTMLElement]>([
      ["the calendar card", () => screen.getByRole("link", { name: "S'abonner avec l'agenda de cet appareil" })],
      ["a shift's cancel button", () => screen.getByRole("button", { name: /Annuler le créneau Bar/ })],
      ["« Indiquer une absence » in the list", () => screen.getByRole("link", { name: "Indiquer une absence" })],
    ])("goes to the page's title from %s, which is removed", async (_name, target) => {
      const held = await renewWhileOn(target)
      expect(held).not.toBeInTheDocument()
      expect(screen.getByRole("heading", { level: 1, name: "Toutes mes inscriptions" })).toHaveFocus()
    })

    it("goes to the title of the absences from their button", async () => {
      await renewWhileOn(() => screen.getByRole("button", { name: "Indiquer une absence" }))
      expect(document.getElementById("org-absence-title")).toHaveFocus()
    })

    it.each<[string, () => HTMLElement]>([
      ["a link of the page", () => screen.getByRole("link", { name: "Retour à la page d'accueil" })],
      ["a link of the absences", () => within(document.getElementById("org-absence")!).getAllByRole("link")[0]],
      ["the page itself, as Safari does after a click", () => { const main = screen.getByRole("main"); main.tabIndex = -1; return main }],
    ])("stays on %s, which is still there", async (_name, target) => {
      expect(await renewWhileOn(target)).toHaveFocus()
    })

    it("says the result after the focus has moved", async () => {
      const frames: FrameRequestCallback[] = []
      vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb))
      const { answers } = pendingRequests()
      render(<OrgPersonalPage token="tok" data={{ ...base, calendarFeed }} />)
      fireEvent.click(screen.getByRole("button", { name: "Renouveler mon lien" }))
      screen.getByRole("link", { name: "S'abonner avec l'agenda de cet appareil" }).focus()
      answers.POST(json({ ok: true }))
      await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus())
      expect(screen.queryByText(/^Ton lien a été renouvelé :/)).toBeNull()
      act(() => frames.forEach((cb) => cb(0)))
      expect(screen.getByText(/^Ton lien a été renouvelé :/)).toHaveAttribute("role", "status")
    })
  })

  it("a refusal that arrives once the person has moved on is said, and the focus stays", async () => {
    const { answers } = pendingRequests()
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(confirmButton())
    const home = screen.getByRole("link", { name: "Retour à la page d'accueil" })
    home.focus()
    answers.DELETE(json({ error: "x", code: "cancel_closed", reason: "deadline" }, 409))
    await waitFor(() => expect(document.getElementById("org-status")).toHaveTextContent(/^Le délai pour annuler toi-même ce créneau est passé/))
    expect(home).toHaveFocus()
  })

  it("a refusal read by the focus is not said a second time", async () => {
    stubFetch(() => json({ error: "x", code: "cancel_closed", reason: "deadline" }, 409))
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(confirmButton())
    await waitFor(() => expect(document.getElementById("org-cancel-closed-r1")).toHaveFocus())
    await new Promise((r) => requestAnimationFrame(r))
    expect(document.getElementById("org-status")).toBeEmptyDOMElement()
  })

  it("during a withdrawal, neither the renewal nor another withdrawal starts", async () => {
    const { answers, fetchMock } = pendingRequests()
    render(<OrgPersonalPage token="tok" data={base} />)
    const renew = screen.getByRole("button", { name: "Renouveler mon lien" })
    const other = screen.getByRole("button", { name: /Quitter la liste d'attente.*Café/ })
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(confirmButton())
    for (const button of [renew, other]) {
      expect(button).toHaveAttribute("aria-disabled", "true")
      fireEvent.click(button)
    }
    expect(fetchMock).toHaveBeenCalledTimes(1)
    answers.DELETE(json({ error: "x" }, 500))
    expect(await screen.findByText(/^L'annulation n'a pas abouti/)).toBeVisible()
    for (const button of [renew, other]) expect(button).not.toHaveAttribute("aria-disabled")
  })

  it("during a renewal: its progress is said, and no withdrawal starts", async () => {
    const { answers, fetchMock } = pendingRequests()
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar/ }))
    fireEvent.click(screen.getByRole("button", { name: "Renouveler mon lien" }))
    expect(screen.getAllByRole("status").some((region) => region.textContent === "Renouvellement…")).toBe(true)
    expect(confirmButton()).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(confirmButton())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    answers.POST(json({ error: "Réessaie." }, 429))
    expect(await screen.findByText("Réessaie.")).toBeInTheDocument()
    expect(confirmButton()).not.toHaveAttribute("aria-disabled")
  })

  it("the highlighted card's link never changes shift under the focus", async () => {
    const { answers } = pendingRequests()
    render(<OrgPersonalPage token="tok" data={{ ...base, registrations: [base.registrations[0], reg({ id: "r2", status: "active", date: "2031-05-03", title: "Café" })] }} />)
    fireEvent.click(screen.getByRole("button", { name: /Annuler le créneau Bar.*Fête/ }))
    fireEvent.click(confirmButton())
    const link = document.getElementById("org-view-r1-next")!
    link.focus()
    answers.DELETE(json({ success: true }))
    await waitFor(() => expect(document.getElementById("org-view-r2-next")).not.toBeNull())
    expect(link).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Annuler le créneau Bar.*Café/ })).toHaveFocus()
  })

  it("shows the renewal failure text with its next step", async () => {
    stubFetch((url, init) => init?.method === "POST"
      ? json({ error: "Trop de tentatives. Réessaie dans une heure." }, 429)
      : json({}))
    render(<OrgPersonalPage token="tok" data={base} />)
    fireEvent.click(screen.getByRole("button", { name: "Renouveler mon lien" }))
    expect(await screen.findByText("Trop de tentatives. Réessaie dans une heure.")).toBeInTheDocument()
    // The actions stay available: a failed renewal did not rotate the link.
    expect(screen.getAllByRole("button", { name: /Annuler le créneau/ }).length).toBeGreaterThan(0)
  })
})

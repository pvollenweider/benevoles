/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, waitFor } from "@testing-library/react"

let search = ""
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  useParams: () => ({ eventSlug: "fete" }),
}))

vi.mock("@/lib/event-kind-server", () => ({ kindOfPublicEvent: async () => "benevolat" }))
vi.mock("next-intl/server", async () => (await import("@/i18n/testing")).frenchServer)

import SuccessPage, { generateMetadata } from "@/app/[eventSlug]/success/page"
import { siteName } from "@/lib/site"
import texts from "../../../messages/fr/signup/signup-success.json"

const UNPROVEN_HEADING = texts.heading.received
const PERSONAL_LINK_EMAIL_NOTE = texts.personalLink.inEmail

// The confirmation of the embedded sign-up (#948): the personal link in a new tab and in the
// email, no push button (a third-party frame may not ask for notifications), back to the schedule.

const registration = {
  volunteer: { firstName: "Aline", email: "aline@example.org" },
  registrations: [{ shift: { label: "Bar", date: "2030-06-01T00:00:00.000Z", startTime: "10:00" } }],
  confirmationHtml: null,
}

describe("success page — embedded (#948)", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    search = ""
  })

  it("says the email has the personal link, opens it in a new tab, offers no push, goes back to the schedule", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(registration))))
    search = "token=tok-1&org=club&groupe=abcd2345&embed=1"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))

    expect(await screen.findByText(PERSONAL_LINK_EMAIL_NOTE)).toBeInTheDocument()
    const personal = screen.getByRole("link", { name: "Accéder à mon inscription (ouvre dans un nouvel onglet)" })
    expect(personal).toHaveAttribute("href", "/my/tok-1")
    expect(personal).toHaveAttribute("target", "_blank")
    await waitFor(() => expect(screen.queryByText("Chargement des détails")).not.toBeInTheDocument())
    expect(screen.queryByRole("button", { name: /rappels/i })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Revenir au planning" })).toHaveAttribute("href", "/fete?org=club&groupe=abcd2345&embed=1")
    expect(screen.queryByRole("link", { name: /Retour à l.accueil/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Espace organisateur" })).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
  })

  it("outside the frame, links the personal page itself and goes back to the event", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(registration))))
    search = "token=tok-1"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    expect(await screen.findByRole("link", { name: "Accéder à mon inscription" })).not.toHaveAttribute("target")
    expect(screen.queryByText(PERSONAL_LINK_EMAIL_NOTE)).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Revenir à l'événement" })).toHaveAttribute("href", "/fete")
    expect(screen.queryByRole("link", { name: /Retour à l.accueil/ })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Espace organisateur" })).toBeInTheDocument()
  })

  // #1707: reached without a full page load, the page left the tab title on the site's name and
  // focus on the body, so VoiceOver said only « benevol.app » on arrival.
  it("outside the frame too, moves focus to the heading, the same string as the tab title", async () => {
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    const heading = screen.getByRole("heading", { level: 1, name: UNPROVEN_HEADING })
    await waitFor(() => expect(heading).toHaveFocus())
    expect((await generateMetadata({ searchParams: Promise.resolve({}) })).title).toBe(`${UNPROVEN_HEADING} — ${siteName()}`)
  })

  it("with a personal link, the tab title and the focused heading say the same outcome, and focus stays once the details are loaded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(registration))))
    search = "token=tok-1"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    const heading = screen.getByRole("heading", { level: 1 })
    await waitFor(() => expect(heading).toHaveFocus())
    expect((await generateMetadata({ searchParams: Promise.resolve({ token: "tok-1" }) })).title).toBe(`${heading.textContent} — ${siteName()}`)
    await waitFor(() => expect(screen.queryByText("Chargement des détails")).not.toBeInTheDocument())
    expect(heading).toHaveFocus()
  })

  it("a confirmation by email awaited: the title asks to check the emails, as the heading does", async () => {
    search = "confirm=1&held=1"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    const heading = screen.getByRole("heading", { level: 1 })
    const title = (await generateMetadata({ searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(search))) })).title
    expect(title).toBe(`${heading.textContent} — ${siteName()}`)
  })
})

// A public sign-up without proof of the address (AUTHZ-01, #285): the server answers the same
// whatever happened, so the page claims nothing (no place, waitlist or request) and sends to the
// emails; no dead end (#1097): the guide on the personal link, and back to the event.
describe("success page — public sign-up without a link", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    search = ""
  })

  it("says the request was received and the emails tell the rest, links the guide, goes back to the event", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    search = "org=club"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    expect(screen.getByRole("heading", { level: 1, name: UNPROVEN_HEADING })).toBeInTheDocument()
    expect(screen.getByText(texts.received.text.replace(/\s+/g, " "))).toBeInTheDocument()
    expect(screen.queryByText(/Inscription confirmée|liste d'attente|Demande envoyée/)).not.toBeInTheDocument()
    expect(screen.queryByText(PERSONAL_LINK_EMAIL_NOTE)).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: /^En savoir plus sur ton lien personnel/ })).toHaveAttribute("href", "/doc/lien-personnel")
    expect(screen.queryByRole("link", { name: /Accéder à mon inscription/ })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Revenir à l'événement" })).toHaveAttribute("href", "/fete?org=club")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("claims no outcome even when the address carries one", async () => {
    vi.stubGlobal("fetch", vi.fn())
    search = "waitlist=1&requested=1&active=0"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    expect(screen.getByRole("heading", { level: 1, name: UNPROVEN_HEADING })).toBeInTheDocument()
    expect(screen.queryByText(/Comment ça marche|sur validation/)).not.toBeInTheDocument()
  })

  it("embedded, the heading takes the focus", async () => {
    vi.stubGlobal("fetch", vi.fn())
    search = "embed=1"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
  })
})

// A sign-up that got a place on one shift and the waiting list on another.
describe("success page — places and a waiting list", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    search = ""
  })

  it("keeps « Inscription confirmée ! » and says which part is only a waiting list", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(registration))))
    search = new URLSearchParams({ token: "tok-1", waitlisted: "1" }).toString()
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    expect(await screen.findByRole("heading", { level: 1, name: "Inscription confirmée !" })).toBeInTheDocument()
    expect(screen.getByText(/Un de tes créneaux est complet : pour ce créneau, tu es sur la liste d'attente/)).toBeInTheDocument()
  })

  it("shows no such notice for a sign-up with places only", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(registration))))
    search = new URLSearchParams({ token: "tok-1" }).toString()
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    expect(await screen.findByRole("heading", { level: 1, name: "Inscription confirmée !" })).toBeInTheDocument()
    expect(screen.queryByText(/liste d'attente/)).toBeNull()
  })
})

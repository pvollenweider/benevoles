/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup, waitFor, within } from "@/i18n/testing-render"
import { render as renderAlone } from "@testing-library/react"
import { textsIn } from "@/i18n/testing"
import { textsOutsideCatalogue } from "@/i18n/outside-catalogue"

import CalendarSubscribeCard from "../public/CalendarSubscribeCard"

// « Mon calendrier » on the personal page (#961).
const HTTPS = "https://fete.benevol.app/api/public/registrations/cmreg0000001-1abc/calendar.ics"
const WEBCAL = HTTPS.replace("https:", "webcal:")

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true, writable: true })
}

describe("CalendarSubscribeCard", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { cb(0); return 0 })
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    setClipboard(undefined)
  })

  it("is a named region with the webcal link, described for the devices it suits, and the address as text", () => {
    render(<CalendarSubscribeCard webcalUrl={WEBCAL} httpsUrl={HTTPS} downloadHref={null} />)
    expect(screen.getByRole("region", { name: "Mon calendrier" })).toBeInTheDocument()
    const link = screen.getByRole("link", { name: "S'abonner avec l'agenda de cet appareil" })
    expect(link).toHaveAttribute("href", WEBCAL)
    expect(link).toHaveAccessibleDescription(/Android/)
    expect(link).toHaveClass("min-h-11")
    expect(screen.getByText("Google Agenda ou autre agenda en ligne")).toHaveClass("min-h-11")
    expect(screen.getByText(HTTPS).tagName).toBe("SPAN")
    // One file link only with several shifts.
    expect(screen.queryByRole("link", { name: /Télécharger/ })).toBeNull()
    expect(screen.getByRole("status")).toHaveTextContent("")
  })

  it("copies the https address with a visible and announced confirmation", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })
    render(<CalendarSubscribeCard webcalUrl={WEBCAL} httpsUrl={HTTPS} downloadHref={null} />)
    const copy = screen.getByRole("button", { name: "Copier l'adresse de l'abonnement" })
    expect(copy).toHaveClass("min-h-11")
    fireEvent.click(copy)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Adresse copiée."))
    expect(writeText).toHaveBeenCalledWith(HTTPS)
    expect(screen.getByRole("status")).not.toHaveClass("sr-only")
  })

  it("selects the address and says how to copy it by hand when the clipboard refuses", async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error("denied")) })
    render(<CalendarSubscribeCard webcalUrl={WEBCAL} httpsUrl={HTTPS} downloadHref={null} />)
    fireEvent.click(screen.getByRole("button", { name: "Copier l'adresse de l'abonnement" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Copie impossible : appuie longuement sur l'adresse pour la copier, ou sélectionne-la."))
    expect(window.getSelection()?.toString()).toBe(HTTPS)
  })

  it("keeps the per-event introduction as one paragraph", () => {
    render(<CalendarSubscribeCard webcalUrl={WEBCAL} httpsUrl={HTTPS} downloadHref={null} />)
    expect(screen.getByText(/^Abonne ton agenda à tes créneaux confirmés : .*parfois un jour\)\.$/)).toHaveClass("text-sm", "text-gray-700")
    expect(screen.queryByText(/ancien abonnement/)).toBeNull()
  })

  it("says every event of the association, then the duplicate warning, as two paragraphs", () => {
    render(<CalendarSubscribeCard webcalUrl={WEBCAL} httpsUrl={HTTPS} downloadHref={null} organizationName="Asso" />)
    const card = screen.getByRole("region", { name: "Mon calendrier" })
    for (const paragraph of [/^Abonne ton agenda à tous tes créneaux confirmés chez Asso\. /, /^Tu t'es déjà abonné au calendrier d'un seul événement \?/]) {
      expect(within(card).getByText(paragraph)).toHaveClass("text-sm", "text-gray-700")
    }
  })

  it("keeps the one-off file of the whole planning, said not to update", () => {
    render(<CalendarSubscribeCard webcalUrl={WEBCAL} httpsUrl={HTTPS} downloadHref="/api/public/registrations/tok/calendar" />)
    const file = screen.getByRole("link", { name: "Télécharger tout mon planning (fichier pour agenda)" })
    expect(file).toHaveAttribute("href", "/api/public/registrations/tok/calendar")
    expect(file).toHaveAttribute("download")
    expect(file).toHaveClass("min-h-11")
    expect(file).toHaveAccessibleDescription("Ouvre ce fichier avec ton agenda pour y ajouter tes créneaux une seule fois. Il ne se met pas à jour : l'abonnement ci-dessus, oui.")
  })

  it.each([undefined, "Asso"])("takes every text from the catalogue (organisation: %s)", async (organizationName) => {
    setClipboard({ writeText: vi.fn().mockResolvedValue(undefined) })
    renderAlone(<CalendarSubscribeCard webcalUrl={WEBCAL} httpsUrl={HTTPS} downloadHref="/dl" organizationName={organizationName} />, { wrapper: textsIn("fr-x-pseudo") })
    expect(textsOutsideCatalogue([HTTPS])).toEqual([])
    fireEvent.click(screen.getByRole("button", { name: /Copier/ }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("[Adresse copiée.]"))
  })
})

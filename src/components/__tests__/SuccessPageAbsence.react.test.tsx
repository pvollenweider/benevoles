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

import type { SignupAbsence } from "@/lib/volunteer-absence-copy"
import SuccessPage from "@/app/[eventSlug]/success/page"

// A sign-up on days the person said they would be away (#1923): the confirmation recalls it, only
// behind their link, in words before the colour, with where to read more.
const NOTICE = /^(Attention\s:\s)?Le mardi 3 juin 2031 tombe pendant ton absence du lundi 2 juin 2031 au vendredi 6 juin 2031\. Si tu ne peux pas venir, retire-toi ou préviens Club\.$/
const ABSENCE: SignupAbsence = { held: [{ fromDay: "2031-06-02", untilDay: "2031-06-06", days: ["2031-06-03"] }], waiting: [], organizationName: "Club" }
const registration = (absence: SignupAbsence | null) => ({
  volunteer: { firstName: "Aline", email: "aline@example.org" },
  registrations: [{ shift: { label: "Bar", date: "2031-06-03T00:00:00.000Z", startTime: "10:00" } }],
  confirmationHtml: null,
  absence,
})

describe("success page — sign-up during an absence (#1923)", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    search = ""
  })

  it("recalls the absence once the details load, under the heading, with a word before the colour", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(registration(ABSENCE)))))
    search = "token=tok-1"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    const text = await screen.findByText(NOTICE)
    expect(text.closest("p")).toHaveTextContent(/^Attention\s:\sLe mardi 3 juin 2031/)
    // The prefix opens the first paragraph only.
    expect(screen.getByText(/^Si tu reviens plus tôt, change les dates/)).not.toHaveTextContent(/Attention/)
    expect(screen.getByRole("link", { name: /En savoir plus sur les absences/ })).toHaveAttribute("href", "/doc/ma-page-personnelle#indiquer-une-absence")
    expect(screen.getByRole("status")).toHaveAttribute("aria-atomic", "false")
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
  })

  it("shows nothing when no date is concerned", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(registration(null)))))
    search = "token=tok-1"
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    await waitFor(() => expect(screen.queryByText("Chargement des détails")).not.toBeInTheDocument())
    expect(screen.queryByText(/Attention/)).not.toBeInTheDocument()
  })

  it("never asks without the link: the public confirmation stays neutral", async () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    render(await SuccessPage({ params: Promise.resolve({ eventSlug: "fete" }) }))
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
    expect(screen.queryByText(/absence/)).not.toBeInTheDocument()
  })
})

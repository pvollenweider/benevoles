/**
 * @vitest-environment jsdom
 */
import { textsIn } from "@/i18n/testing"
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react"
import SignupEmailConfirmation, { type SignupConfirmationDetails } from "../public/SignupEmailConfirmation"

const details: SignupConfirmationDetails = {
  eventTitle: "Fête du village",
  eventSlug: "fete",
  organizationName: "Asso",
  firstShifts: [
    { label: "Bar", roleName: "Bar", date: "2026-11-14", startTime: "10:00", endTime: "12:00", waitlist: false, requiresApproval: false },
    { label: "Accueil", roleName: "Accueil", date: "2026-11-15", startTime: "14:00", endTime: "16:00", waitlist: true, requiresApproval: false },
  ],
  identity: { name: "Nadia Berisha", phone: "079 555 12 34" },
  deadline: { day: "mercredi 11 novembre", time: "11:00" },
  counts: null,
}

describe("confirmation page (#1253)", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it("shows the name and phone the click will save, and what to do if the request is not theirs", () => {
    render(<SignupEmailConfirmation token="tok" state="pending" details={details} />, { wrapper: textsIn("fr") })
    expect(screen.getByText("Nom : Nadia Berisha")).toBeInTheDocument()
    expect(screen.getByText("Téléphone : 079 555 12 34")).toBeInTheDocument()
    expect(screen.getByText(/Tu n'as rien à faire/)).toBeInTheDocument()
  })

  it("says nothing about the person when there is no identity to show", () => {
    render(<SignupEmailConfirmation token="tok" state="pending" details={{ ...details, identity: null }} />, { wrapper: textsIn("fr") })
    expect(screen.queryByText(/Ta confirmation enregistre/)).not.toBeInTheDocument()
  })

  it("shows the shifts and the deadline, and confirms only on the button", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, already: false, counts: { active: 1, requested: 0, waiting: 1 } }) })
    vi.stubGlobal("fetch", fetchMock)
    render(<SignupEmailConfirmation token="tok" state="pending" details={details} />, { wrapper: textsIn("fr") })
    expect(screen.getByRole("heading", { name: "Confirme ton inscription" })).not.toHaveFocus()
    expect(screen.getByText(/Bar/)).toBeInTheDocument()
    expect(screen.getByText(/mercredi 11 novembre à 11:00/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Confirmer mon inscription" }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/public/confirmations/tok/confirm", { method: "POST" }))
    await waitFor(() => expect(screen.getByRole("heading", { name: "Inscription confirmée" })).toHaveFocus())
    expect(screen.getByText(/1 place confirmée/)).toBeInTheDocument()
    expect(screen.getByText(/1 créneau en liste d'attente/)).toBeInTheDocument()
  })

  it("an expired link explains how to ask again and links back to the event", () => {
    render(<SignupEmailConfirmation token="tok" state="expired" details={details} />, { wrapper: textsIn("fr") })
    expect(screen.getByRole("heading", { name: "Ce lien a expiré" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Revenir à l'événement" })).toHaveAttribute("href", "/fete")
    expect(screen.queryByRole("button", { name: "Confirmer mon inscription" })).not.toBeInTheDocument()
  })

  it("a repeated click shows the recorded result", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, already: true, counts: { active: 2, requested: 0, waiting: 0 } }) }))
    render(<SignupEmailConfirmation token="tok" state="pending" details={details} />, { wrapper: textsIn("fr") })
    fireEvent.click(screen.getByRole("button", { name: "Confirmer mon inscription" }))
    expect(await screen.findByRole("heading", { name: "Inscription confirmée" })).toBeInTheDocument()
    expect(screen.getByText(/2 places confirmées/)).toBeInTheDocument()
  })

  it("a failed request says nothing was confirmed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: "Erreur" }) }))
    render(<SignupEmailConfirmation token="tok" state="pending" details={details} />, { wrapper: textsIn("fr") })
    fireEvent.click(screen.getByRole("button", { name: "Confirmer mon inscription" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Erreur")
    expect(screen.getByRole("button", { name: "Confirmer mon inscription" })).toBeInTheDocument()
  })
  it.each([
    ["cancelled", "Cette demande a été annulée"],
    ["replaced", "Cette demande a été remplacée"],
    ["expired", "Ce lien a expiré"],
    ["gone", "Ce lien ne fonctionne plus"],
  ])("a 410 with code %s shows « %s » (#1592)", async (code, heading) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 410, json: async () => ({ error: "…", code }) }))
    render(<SignupEmailConfirmation token="tok" state="pending" details={details} />, { wrapper: textsIn("fr") })
    fireEvent.click(screen.getByRole("button", { name: "Confirmer mon inscription" }))
    // The button is gone: focus moves to the heading, so that the result is announced.
    await waitFor(() => expect(screen.getByRole("heading", { name: heading })).toHaveFocus())
    expect(screen.queryByRole("button", { name: "Confirmer mon inscription" })).not.toBeInTheDocument()
  })
})

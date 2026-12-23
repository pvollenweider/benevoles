/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

import RecentCancellations from "../admin/registrations/RecentCancellations"
import type { RecentCancellation } from "@/lib/registration-restore"

// « Annulations récentes » (#809): restore a cancelled place, optionally with a new personal link.

const row: RecentCancellation = {
  id: "r1",
  volunteerId: "v1",
  shiftId: "s1",
  volunteerName: "Chloé Roy",
  hasEmail: true,
  shift: "Bar, samedi 4 juillet, de 10h à 12h",
  previousStatus: "active",
  cancelled: "Annulée par la personne le 30 juin à 14:05",
  blocked: null,
}

describe("RecentCancellations", () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    vi.stubGlobal("fetch", (url: unknown, init?: RequestInit) =>
  // The absence and availability read of the acknowledgement (#1923): nothing to tick here.
  String(url).includes("/availability/fit")
    ? Promise.resolve(new Response(JSON.stringify({ inUse: false, fits: [] }), { status: 200, headers: { "Content-Type": "application/json" } }))
    : fetchMock(url as string, init))
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: "active" }), { status: 200 }))
  })
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals() })

  it("names each button after the person and the shift, the visible word first", () => {
    render(<RecentCancellations rows={[row]} />)
    expect(screen.getByRole("button", { name: "Rétablir l'inscription de Chloé Roy, Bar, samedi 4 juillet, de 10h à 12h" })).toBeInTheDocument()
  })

  it("shows the reason instead of the button when the spot was taken", () => {
    render(<RecentCancellations rows={[{ ...row, blocked: "Complet : la place a été reprise." }]} />)
    expect(screen.queryByRole("button", { name: /Rétablir/ })).toBeNull()
    expect(screen.getByText("Complet : la place a été reprise.")).toBeInTheDocument()
  })

  it("says when there is nothing to restore", () => {
    render(<RecentCancellations rows={[]} />)
    expect(screen.getByText("Aucune annulation à rétablir sur un créneau à venir.")).toBeInTheDocument()
  })

  it("restores without a new link by default, then announces it and focuses the heading", async () => {
    render(<RecentCancellations rows={[row]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Rétablir l'inscription/ }))
    const box = screen.getByRole("checkbox", { name: "Le lien a été utilisé par quelqu'un d'autre : envoyer un nouveau lien" })
    expect(box).not.toBeChecked()
    fireEvent.click(screen.getByRole("button", { name: "Rétablir" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Inscription de Chloé Roy rétablie."))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ newLink: false })
    expect(fetchMock.mock.calls[0][0]).toBe("/api/admin/registrations/r1/restore")
    expect(screen.getByRole("heading", { name: "Annulations récentes" })).toHaveFocus()
    expect(refresh).toHaveBeenCalled()
  })

  it("drops the pending message when the section is unmounted before it is said (no update after unmount)", async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout")
    const { unmount } = render(<RecentCancellations rows={[row]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Rétablir l'inscription/ }))
    fireEvent.click(screen.getByRole("button", { name: "Rétablir" }))
    // The focus moves and the message is scheduled in the same step: the timer is pending here.
    await waitFor(() => expect(screen.getByRole("heading", { name: "Annulations récentes" })).toHaveFocus())
    const announce = setTimeoutSpy.mock.calls.findIndex(([, ms]) => ms === 150)
    expect(announce).toBeGreaterThanOrEqual(0)
    unmount()
    // Left pending, it ran after the test file's jsdom was gone (« window is not defined »).
    expect(clearTimeoutSpy).toHaveBeenCalledWith(setTimeoutSpy.mock.results[announce].value)
    setTimeoutSpy.mockRestore()
    clearTimeoutSpy.mockRestore()
  })

  it("sends the new-link option when checked", async () => {
    render(<RecentCancellations rows={[row]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Rétablir l'inscription/ }))
    fireEvent.click(screen.getByRole("checkbox"))
    fireEvent.click(screen.getByRole("button", { name: "Rétablir" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Inscription de Chloé Roy rétablie, avec un nouveau lien personnel."))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ newLink: true })
  })

  it("keeps the dialog open with the server's reason on a refusal", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "Ce créneau est complet : la place a été reprise." }), { status: 409 }))
    render(<RecentCancellations rows={[row]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Rétablir l'inscription/ }))
    fireEvent.click(screen.getByRole("button", { name: "Rétablir" }))
    await waitFor(() => expect(screen.getByText("Ce créneau est complet : la place a été reprise.")).toBeInTheDocument())
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(refresh).not.toHaveBeenCalled()
  })

  // A full or closed shift (AUTHZ-15): « Rétablir » stays, its dialog warns and sends the confirmation.
  const need = { shiftId: "s1", key: "o1|restore|r1|s1|open|2|2", closed: false, full: true, markedFull: false, occupied: 2, capacity: 2, roleName: "Bar", label: "Bar", date: "2030-07-04", startTime: "10:00", endTime: "12:00" }

  it("warns from the start on a full shift, and sends the confirmation with the first confirm", async () => {
    render(<RecentCancellations rows={[{ ...row, override: need }]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Rétablir l'inscription/ }))
    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveAccessibleDescription(/Ce créneau est complet\u00a0: 2 places sur 2 sont prises\. Il y aura 3 personnes pour 2 places\./)
    fireEvent.click(screen.getByRole("button", { name: "Rétablir quand même" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Inscription de Chloé Roy rétablie."))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ newLink: false, shiftOverride: [need.key] })
  })

  it("warns inside the open dialog when the shift filled meanwhile: focus back on Cancel, the next confirm sends the key", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: "shift_override", error: "x", shifts: [need] }), { status: 409 }))
    render(<RecentCancellations rows={[row]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Rétablir l'inscription/ }))
    fireEvent.click(screen.getByRole("button", { name: "Rétablir" }))
    const confirm = await screen.findByRole("button", { name: "Rétablir quand même" })
    await waitFor(() => expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus())
    expect(screen.getByText(/Attention/).closest("p")).toHaveTextContent("Ce créneau est complet")
    fireEvent.click(confirm)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ newLink: false, shiftOverride: [need.key] })
  })
})

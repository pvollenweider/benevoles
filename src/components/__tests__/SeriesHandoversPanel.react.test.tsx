/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react"

// « Passations de séries » (#1923, lot 5d-4): buttons named by people and slot, the dialog's
// lead names them, after a decision focus on the heading and the result said (an alert when
// nothing happened), a failed request keeps the dialog open.

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

import SeriesHandoversPanel from "@/components/admin/registrations/SeriesHandoversPanel"
import type { OrganiserHandover } from "@/lib/series-handover-admin"

const base: OrganiserHandover = {
  id: "ho1", status: "approval", holderName: "Thomas Weber", recipientName: "Sofia Rossi", recipientEmail: "sofia.rossi@example.org",
  roleName: "Bar", startTime: "18:00", endTime: "22:00", transfer: ["2099-03-10", "2099-03-17"], keptDuringWait: ["2099-03-03"],
  lastDay: "2099-03-15", endReason: null, endedDay: null,
}
const res = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

afterEach(() => { cleanup(); vi.unstubAllGlobals(); refresh.mockReset() })

describe("SeriesHandoversPanel", () => {
  it("lists what to decide with the dates kept said in words, and the other states", () => {
    render(<SeriesHandoversPanel eventId="e1" today="2099-03-01" handovers={[
      base,
      { ...base, id: "ho2", status: "open", recipientName: null, recipientEmail: "lea@example.org" },
      { ...base, id: "ho3", status: "expired", endReason: "approval_expired" },
    ]} />)
    expect(screen.getByRole("heading", { level: 2, name: "Passations de séries (bêta)" })).toBeInTheDocument()
    expect(screen.getByText(/^Attention.+le mardi 3 mars reste à Thomas Weber/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /^Valider la passation, Thomas Weber à Sofia Rossi, Bar, le mardi/ })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /^Refuser, Thomas Weber à Sofia Rossi/ })).toBeInTheDocument()
    expect(screen.getByText(/a proposé sa série à lea@example.org/)).toBeInTheDocument()
    expect(screen.getByText("Expirée sans décision de l'organisation")).toBeInTheDocument()
  })

  it("validates after a confirmation naming the people, then focuses the heading and says it", async () => {
    const fetch = vi.fn(() => res({ kind: "applied" }))
    vi.stubGlobal("fetch", fetch)
    render(<SeriesHandoversPanel eventId="e1" today="2099-03-01" handovers={[base]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Valider la passation, / }))
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveAccessibleDescription(/Thomas Weber passe ses 2 dates à Sofia Rossi/)
    fireEvent.click(screen.getByRole("button", { name: "Valider la passation" }))
    await waitFor(() => expect(screen.getByRole("heading", { level: 2 })).toHaveFocus())
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Passation validée.+Sofia Rossi reprend la série de Thomas Weber/))
    expect(fetch).toHaveBeenCalledWith("/api/admin/events/e1/handovers/ho1", expect.objectContaining({ method: "POST", body: JSON.stringify({ approve: true }) }))
    expect(refresh).toHaveBeenCalled()
  })

  it("says a refusal by the rules in the alert, not as a success", async () => {
    vi.stubGlobal("fetch", vi.fn(() => res({ kind: "refused", reason: "full" })))
    render(<SeriesHandoversPanel eventId="e1" today="2099-03-01" handovers={[base]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Valider la passation, / }))
    fireEvent.click(await screen.findByRole("button", { name: "Valider la passation" }))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/n'a pas pu se faire.+un des créneaux est complet/))
    expect(screen.getByRole("status")).toHaveTextContent("")
  })

  it("keeps the dialog open with its error when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))))
    render(<SeriesHandoversPanel eventId="e1" today="2099-03-01" handovers={[base]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Refuser, / }))
    fireEvent.click(await screen.findByRole("button", { name: "Refuser la passation" }))
    expect(await screen.findByText(/La connexion a échoué/)).toBeInTheDocument()
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    expect(refresh).not.toHaveBeenCalled()
  })

  it("reads the dates kept by the holder when the dialog opens, and tells an expired session apart", async () => {
    vi.stubGlobal("fetch", vi.fn(() => res({ error: "x" }, 401)))
    render(<SeriesHandoversPanel eventId="e1" today="2099-03-01" handovers={[base]} />)
    fireEvent.click(screen.getByRole("button", { name: /^Valider la passation, / }))
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveAccessibleDescription(/le mardi 3 mars reste à Thomas Weber/)
    fireEvent.click(screen.getByRole("button", { name: "Valider la passation" }))
    expect(await screen.findByText(/Votre session a expiré/)).toBeInTheDocument()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })
})

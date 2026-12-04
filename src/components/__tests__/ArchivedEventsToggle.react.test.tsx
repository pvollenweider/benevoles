/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react"
import ArchivedEventsToggle from "../admin/ArchivedEventsToggle"
import UnarchiveButton from "../admin/UnarchiveButton"
import AnnounceProvider from "../admin/AnnounceProvider"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

describe("ArchivedEventsToggle (#1634)", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("folds the archived events by default and unfolds them on request", () => {
    render(<ArchivedEventsToggle count={6}><p>Kermesse</p></ArchivedEventsToggle>)
    const button = screen.getByRole("button", { name: /Événements archivés \(6\)/ })
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(screen.queryByText("Kermesse")).not.toBeVisible()
    fireEvent.click(button)
    expect(screen.getByRole("button", { name: /Événements archivés \(6\)/ })).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText("Kermesse")).toBeVisible()
  })
})

describe("UnarchiveButton (#1634)", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("sends the event back to draft, never straight to published", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)
    render(<AnnounceProvider><h1 id="page-heading" tabIndex={-1}>Événements</h1><UnarchiveButton eventId="e1" eventTitle="Kermesse" /></AnnounceProvider>)
    fireEvent.click(screen.getByRole("button", { name: /^Désarchiver\s*Kermesse$/ }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/events/e1", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ publicStatus: "draft" }) }))
    await waitFor(() => expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent("repassé en brouillon : Kermesse"))
  })

  it("says so when it fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }))
    render(<UnarchiveButton eventId="e1" eventTitle="Kermesse" />)
    fireEvent.click(screen.getByRole("button", { name: /Désarchiver/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Impossible de désarchiver")
  })
})

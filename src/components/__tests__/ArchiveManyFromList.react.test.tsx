/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, within, fireEvent, waitFor } from "@testing-library/react"
import AttentionList from "../admin/AttentionList"
import AnnounceProvider from "../admin/AnnounceProvider"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

// « Les archiver… » of the grouped item (#1634): a confirmation in place that lists the events.

const group = {
  id: "ended-group", severity: "low" as const, eventTitle: "3 événements",
  message: "Terminés depuis plus de 30 jours et toujours publiés.", action: "Les archiver", href: "/admin/events",
  archiveEvents: [
    { id: "e1", title: "Trail des Sapins", endDate: "2020-05-04" },
    { id: "e2", title: "Vide-grenier", endDate: "2020-06-20" },
    { id: "e3", title: "Kermesse", endDate: "2020-06-28" },
  ],
}

const renderGroup = () => render(
  <AnnounceProvider>
    <AttentionList items={[group]} />
  </AnnounceProvider>,
)

describe("grouped archive (#1634)", () => {
  beforeEach(() => refresh.mockClear())
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("shows one line with a button naming the count, not one per event", () => {
    renderGroup()
    expect(screen.getAllByRole("listitem")).toHaveLength(1)
    expect(screen.getByText("3 événements")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /^Les archiver…\s*:\s*3 événements terminés$/ })).toBeInTheDocument()
  })

  it("lists the events, all checked, moves the focus into the dialog and gives it back on cancel", () => {
    renderGroup()
    const opener = screen.getByRole("button", { name: /^Les archiver/ })
    fireEvent.click(opener)
    const dialog = screen.getByRole("alertdialog", { name: "Archiver ces événements terminés ?" })
    const boxes = within(dialog).getAllByRole("checkbox")
    expect(boxes).toHaveLength(3)
    expect(boxes.every((b) => (b as HTMLInputElement).checked)).toBe(true)
    expect(boxes[0]).toHaveFocus()
    expect(within(dialog).getByRole("group", { name: "Événements à archiver" })).toBeInTheDocument()
    expect(within(dialog).getByRole("checkbox", { name: /Trail des Sapins/ })).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Archiver 3 événements" })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole("button", { name: "Annuler" }))
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(screen.getByRole("button", { name: /^Les archiver/ })).toHaveFocus()
  })

  it("Escape cancels", () => {
    renderGroup()
    fireEvent.click(screen.getByRole("button", { name: /^Les archiver/ }))
    fireEvent.keyDown(screen.getByRole("checkbox", { name: /Trail/ }), { key: "Escape" })
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("archives only the checked events, one PATCH each, then voices it and focuses the heading", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)
    renderGroup()
    fireEvent.click(screen.getByRole("button", { name: /^Les archiver/ }))
    fireEvent.click(screen.getByRole("checkbox", { name: /Kermesse/ }))
    fireEvent.click(screen.getByRole("button", { name: "Archiver 2 événements" }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/events/e1", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ publicStatus: "archived" }) }))
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/events/e2", expect.anything())
    expect(fetchMock).not.toHaveBeenCalledWith("/api/admin/events/e3", expect.anything())
    expect(screen.getByRole("heading", { name: "Ce qui demande votre attention" })).toHaveFocus()
    // The live region is written a tick after the click, like the other announcements: wait for it.
    await waitFor(() => expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent("2 événements archivés."))
  })

  it("nothing checked: the button says so and does nothing", () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    renderGroup()
    fireEvent.click(screen.getByRole("button", { name: /^Les archiver/ }))
    for (const box of screen.getAllByRole("checkbox")) fireEvent.click(box)
    const button = screen.getByRole("button", { name: "Aucun événement coché" })
    expect(button).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(button)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("a failure keeps only the failed events listed and checked, with an alert naming them", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => Promise.resolve({ ok: url !== "/api/admin/events/e2" }))
    vi.stubGlobal("fetch", fetchMock)
    renderGroup()
    fireEvent.click(screen.getByRole("button", { name: /^Les archiver/ }))
    fireEvent.click(screen.getByRole("button", { name: "Archiver 3 événements" }))
    // Part of it worked: the text stays, the polite announcement names the failure (no double speech).
    expect(await screen.findByText("Impossible d'archiver : Vide-grenier. Réessayez.")).not.toHaveAttribute("role")
    await waitFor(() => expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent("2 événements archivés. Échec : Vide-grenier."))
    const dialog = screen.getByRole("alertdialog")
    expect(within(dialog).getByRole("checkbox", { name: /Vide-grenier/ })).toBeChecked()
    expect(within(dialog).getByRole("checkbox", { name: /Trail/ })).not.toBeChecked()
    expect(within(dialog).getByRole("button", { name: "Archiver 1 événement" })).toBeInTheDocument()
    // What worked is not repeated on a second try.
    fetchMock.mockClear()
    fireEvent.click(within(dialog).getByRole("button", { name: "Archiver 1 événement" }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/events/e2", expect.anything())
  })

  it("nothing archived: the failure is an alert, not an announcement", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }))
    renderGroup()
    fireEvent.click(screen.getByRole("button", { name: /^Les archiver/ }))
    fireEvent.click(screen.getByRole("button", { name: "Archiver 3 événements" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Impossible d'archiver : Trail des Sapins, Vide-grenier, Kermesse. Réessayez.")
    expect(refresh).not.toHaveBeenCalled()
  })
})

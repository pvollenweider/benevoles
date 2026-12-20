/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import ActivityLog from "@/components/admin/ActivityLog"
import EventLogExplorer from "@/components/admin/EventLogExplorer"

// #1798: the activity log and the event log drop an answer for an older filter (or a « Charger
// plus » sent before the filter changed), and never send the new filter with the old cursor.

type Pending = { url: string; resolve: (body: unknown) => void; reject: () => void }

function heldFetch() {
  const pending: Pending[] = []
  vi.stubGlobal("fetch", vi.fn((url: string) => new Promise((resolve, reject) => {
    pending.push({ url, resolve: (body) => resolve({ ok: true, status: 200, json: async () => body }), reject: () => reject(new TypeError("network")) })
  })))
  return pending
}

const orgEntry = (id: string, actorLabel: string) => ({ id, actorType: "admin", actorId: null, actorLabel, action: "member.created", entityType: "Member", entityId: id, changes: null, createdAt: "2026-12-01T10:00:00Z" })
const flush = () => new Promise((r) => setTimeout(r, 0))

describe("ActivityLog (#1798)", () => {
  beforeEach(() => vi.unstubAllGlobals())
  afterEach(cleanup)

  it("drops the answer for an older filter that arrives last", async () => {
    const pending = heldFetch()
    render(<ActivityLog />)
    await waitFor(() => expect(pending).toHaveLength(1))
    fireEvent.change(screen.getByLabelText("Filtrer par type"), { target: { value: "AdminUser" } })
    await waitFor(() => expect(pending).toHaveLength(2))
    expect(pending[1].url).toContain("entityType=AdminUser")
    pending[1].resolve({ entries: [orgEntry("b", "Nouveau Filtre")], nextCursor: null })
    expect(await screen.findByText("Nouveau Filtre")).toBeInTheDocument()
    pending[0].resolve({ entries: [orgEntry("a", "Ancien Filtre")], nextCursor: "c1" })
    await flush()
    expect(screen.queryByText("Ancien Filtre")).toBeNull()
    expect(screen.getByText("Nouveau Filtre")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Charger plus" })).toBeNull()
  })

  it("drops a « Charger plus » page of the previous filter, and shows a failed reload", async () => {
    const pending = heldFetch()
    render(<ActivityLog />)
    await waitFor(() => expect(pending).toHaveLength(1))
    pending[0].resolve({ entries: [orgEntry("a", "Ancien Filtre")], nextCursor: "c1" })
    fireEvent.click(await screen.findByRole("button", { name: "Charger plus" }))
    await waitFor(() => expect(pending).toHaveLength(2))
    fireEvent.change(screen.getByLabelText("Filtrer par type"), { target: { value: "AdminUser" } })
    await waitFor(() => expect(pending).toHaveLength(3))
    // The previous filter's list is gone at once, and its next page is dropped.
    expect(screen.queryByText("Ancien Filtre")).toBeNull()
    pending[1].resolve({ entries: [orgEntry("a2", "Page Suivante")], nextCursor: null })
    pending[2].reject()
    expect(await screen.findByRole("alert")).toHaveTextContent("Impossible de charger le journal d'activité.")
    expect(screen.queryByText("Page Suivante")).toBeNull()
  })
})

describe("EventLogExplorer (#1798)", () => {
  beforeEach(() => vi.unstubAllGlobals())
  afterEach(cleanup)

  it("drops the answer for an older filter, and never sends the new filter with the old cursor", async () => {
    const pending = heldFetch()
    render(<EventLogExplorer eventId="evt-1" />)
    await waitFor(() => expect(pending).toHaveLength(1))
    const entity = screen.getByLabelText("Type d'élément") as HTMLSelectElement
    fireEvent.change(entity, { target: { value: entity.options[1].value } })
    await waitFor(() => expect(pending).toHaveLength(2))
    pending[1].resolve({ entries: [], shiftLabels: {}, nextCursor: null })
    expect(await screen.findByText("Aucune entrée pour ces filtres.")).toBeInTheDocument()
    pending[0].resolve({ entries: [{ ...orgEntry("a", "x"), entityType: "Shift" }], shiftLabels: {}, nextCursor: "old-cursor" })
    await flush()
    expect(screen.getByText("Aucune entrée pour ces filtres.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Charger plus" })).toBeNull()
    expect(pending.every((p) => !p.url.includes("old-cursor"))).toBe(true)
  })
})

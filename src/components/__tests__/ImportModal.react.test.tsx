/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import ImportModal from "@/components/admin/members/ImportModal"

// The result sentence after an import agrees each count with its number (#1546).

const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } })

const analysis = {
  plan: { lines: [], errors: [], counts: { create: 1, update: 0, skip: 1, error: 0 }, newTags: [], reusedTags: [] },
  fileHash: "f",
  planHash: "p",
  detectedColumns: {},
  totalParsed: 1,
}

async function importWith(result: { created: number; updated: number; skipped: number; totalParsed: number }) {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(json(analysis))
    .mockResolvedValueOnce(json({ ...result, errors: [] }))
  vi.stubGlobal("fetch", fetchMock)
  const { container } = render(<ImportModal onClose={() => {}} onImported={() => {}} />)
  const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [new File(["prenom,nom,email"], "membres.csv", { type: "text/csv" })] } })
  fireEvent.click(screen.getByRole("button", { name: "Analyser le fichier" }))
  fireEvent.click(await screen.findByRole("button", { name: "Importer 1 membre" }))
  return screen.findByText(/^Import terminé/)
}

describe("ImportModal — result sentence (#1546)", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it("uses the singular for one and for zero", async () => {
    const sentence = await importWith({ created: 1, updated: 0, skipped: 1, totalParsed: 1 })
    expect(sentence).toHaveTextContent("Import terminé : 1 créé, 0 mis à jour, 1 ignoré (1 ligne lue).")
  })

  it("uses the plural from two", async () => {
    const sentence = await importWith({ created: 2, updated: 3, skipped: 2, totalParsed: 7 })
    expect(sentence).toHaveTextContent("Import terminé : 2 créés, 3 mis à jour, 2 ignorés (7 lignes lues).")
  })
})

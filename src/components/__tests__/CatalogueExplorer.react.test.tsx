/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, fireEvent } from "@testing-library/react"
import CatalogueExplorer from "@/components/public/CatalogueExplorer"
import { parseCatalogue } from "@/lib/feature-catalogue"
import { buildCatalogueView } from "@/lib/feature-catalogue-view"

const SOURCE = [
  "## Préparer", "", "Mettre en place.", "",
  "| Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche | Depuis |", "|---|---|---|---|---|---|---|",
  "| Absences longues | Une période d'absence. | Bénévole | Disponible | Inscription | [fiche](/fonctionnalites) | 2026-12-22 |",
  "| Badges | Un badge par bénévole. | Organisateur | Disponible | Documents | [fiche](/fonctionnalites) | |",
].join("\n")
const view = (today: string) => buildCatalogueView(parseCatalogue(SOURCE), "https://example.org/repo", () => null, today)

// jsdom drops the trailing space of a visually hidden text in an accessible name; browsers keep it.
afterEach(cleanup)

describe("CatalogueExplorer « Nouveau » (#1916 follow-up)", () => {
  it("marks a new row next to its name, outside its link", () => {
    render(<CatalogueExplorer view={view("2026-12-22")} />)
    expect(screen.getByRole("rowheader", { name: /^Absences longues,\s?Nouveau$/ })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Absences longues" })).toBeInTheDocument()
    expect(screen.getByRole("rowheader", { name: "Badges" })).toBeInTheDocument()
  })

  it("« Nouveautés seulement » keeps the new rows, unticks to undo, and « Tout afficher » clears it", () => {
    render(<CatalogueExplorer view={view("2026-12-22")} />)
    const box = screen.getByRole("checkbox", { name: "Nouveautés seulement (1)" })
    fireEvent.click(box)
    expect(box).toBeChecked()
    expect(screen.queryByRole("rowheader", { name: "Badges" })).not.toBeInTheDocument()
    fireEvent.click(box)
    expect(box).not.toBeChecked()
    expect(screen.getByRole("rowheader", { name: "Badges" })).toBeInTheDocument()
    fireEvent.click(box)
    fireEvent.click(screen.getAllByRole("button", { name: "Tout afficher" })[0])
    expect(box).not.toBeChecked()
  })

  it("stays visible at 0 under other filters, and is absent when nothing is new", () => {
    render(<CatalogueExplorer view={view("2026-12-22")} />)
    fireEvent.change(screen.getByLabelText("Pour qui"), { target: { value: "Organisateur" } })
    expect(screen.getByRole("checkbox", { name: "Nouveautés seulement (0)" })).toBeInTheDocument()
    cleanup()
    render(<CatalogueExplorer view={view("2027-06-01")} />)
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    expect(screen.queryByText("Nouveau")).not.toBeInTheDocument()
  })
})

describe("CatalogueExplorer announcement", () => {
  it("says the new-only filter in the announced sentence", async () => {
    render(<CatalogueExplorer view={view("2026-12-22")} />)
    fireEvent.click(screen.getByRole("checkbox", { name: /Nouveautés seulement/ }))
    expect(await screen.findByText("1 fonctionnalité sur 2, nouveautés seulement", {}, { timeout: 2000 })).toBeInTheDocument()
  })
})

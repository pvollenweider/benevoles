/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, within, fireEvent } from "@testing-library/react"
const push = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

import ReleaseNotes from "../ReleaseNotes"
import type { RenderedRelease } from "@/lib/public-content"

const NEW: RenderedRelease = { version: "2.1.0", date: "2026-10-06", dateLabel: "6 octobre 2026", introHtml: "", sections: [{ title: "Ajouté", html: "<ul><li>Une nouveauté</li></ul>" }] }
const MID: RenderedRelease = { version: "2.0.0", date: "2026-09-30", dateLabel: "30 septembre 2026", introHtml: "<p>Deuxième version.</p>", sections: [] }
const OLD: RenderedRelease = { version: "1.0.0-beta.1", date: "2026-04-24", dateLabel: "24 avril 2026", introHtml: "<p>Première version.</p>", sections: [] }
const ALL = [NEW, MID, OLD].map((r) => ({ version: r.version, dateLabel: r.dateLabel }))
const CHANGELOG = "https://example.org/CHANGELOG.md"

// /nouveautes (#757): one <h1>, one version under its anchored <h2>, a list to choose another.
describe("ReleaseNotes", () => {
  beforeEach(() => push.mockClear())
  afterEach(cleanup)

  it("shows one version, with its date, its sections and the anchored heading", () => {
    render(<ReleaseNotes release={NEW} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    const heading = screen.getByRole("heading", { level: 2, name: "Version 2.1.0" })
    expect(heading).toHaveAttribute("id", "2.1.0")
    expect(document.querySelector('time[datetime="2026-10-06"]')).toHaveTextContent("6 octobre 2026")
    expect(screen.getByRole("heading", { level: 3, name: "Ajouté" })).toBeInTheDocument()
    expect(screen.getByText("Une nouveauté")).toBeInTheDocument()
    // The other versions are not on the page: only their links are.
    expect(screen.queryByText("Deuxième version.")).toBeNull()
    expect(screen.queryByRole("heading", { level: 2, name: "Version 2.0.0" })).toBeNull()
  })

  it("lets the reader choose a version from a list, in a real form that works without a script", () => {
    render(<ReleaseNotes release={MID} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const select = screen.getByRole("combobox", { name: "Choisir une version" })
    expect(select).toHaveValue("2.0.0")
    expect(select).toHaveAttribute("name", "version")
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Version 2.1.0\u2003(6 octobre 2026)",
      "Version 2.0.0\u2003(30 septembre 2026)",
      "Version 1.0.0-beta.1\u2003(24 avril 2026)",
    ])
    const form = select.closest("form")!
    expect(form).toHaveAttribute("method", "get")
    expect(form).toHaveAttribute("action", "/nouveautes")
    // The button is there for a browser without a script, and hidden otherwise (`noscript:`).
    const button = within(form).getByRole("button", { name: "Afficher", hidden: true })
    expect(button).toHaveAttribute("type", "submit")
    expect(button.className).toContain("noscript:inline-flex")
  })

  it("says before the choice that the page changes with it, and how to confirm by keyboard", () => {
    render(<ReleaseNotes release={MID} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const select = screen.getByRole("combobox", { name: "Choisir une version" })
    expect(select).toHaveAccessibleDescription("La version choisie s'affiche aussitôt. Au clavier, validez avec Entrée.")
  })

  it("shows the chosen version as soon as it is chosen with the pointer, the latest by the plain address", () => {
    render(<ReleaseNotes release={MID} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const select = screen.getByRole("combobox", { name: "Choisir une version" })
    fireEvent.change(select, { target: { value: "1.0.0-beta.1" } })
    expect(push).toHaveBeenCalledWith("/nouveautes?version=1.0.0-beta.1")
    fireEvent.change(select, { target: { value: "2.1.0" } })
    expect(push).toHaveBeenLastCalledWith("/nouveautes")
  })

  it("does not follow every press of an arrow key, but follows Enter", () => {
    vi.useFakeTimers()
    render(<ReleaseNotes release={MID} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const select = screen.getByRole("combobox", { name: "Choisir une version" })
    // An arrow key changes the value of a closed list and fires `change`: the page stays.
    fireEvent.keyDown(select, { key: "ArrowDown" })
    fireEvent.change(select, { target: { value: "1.0.0-beta.1" } })
    fireEvent.keyUp(select, { key: "ArrowDown" })
    expect(push).not.toHaveBeenCalled()
    // Enter confirms.
    fireEvent.keyDown(select, { key: "Enter" })
    vi.runAllTimers()
    expect(push).toHaveBeenCalledWith("/nouveautes?version=1.0.0-beta.1")
    vi.useRealTimers()
  })

  // WCAG 3.2.2 / 2.1.1: typing a letter on a closed list picks the option that starts with it, like an arrow.
  it("does not follow a letter typed on the closed list either, and follows the pointer again after a key left the list", () => {
    render(<ReleaseNotes release={MID} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const select = screen.getByRole("combobox", { name: "Choisir une version" })
    fireEvent.keyDown(select, { key: "v" })
    fireEvent.change(select, { target: { value: "1.0.0-beta.1" } })
    fireEvent.keyUp(select, { key: "v" })
    expect(push).not.toHaveBeenCalled()
    // A key pressed and the focus lost before the key came up must not leave the list deaf to the pointer.
    fireEvent.keyDown(select, { key: "ArrowDown" })
    fireEvent.blur(select)
    fireEvent.change(select, { target: { value: "2.1.0" } })
    expect(push).toHaveBeenCalledWith("/nouveautes")
  })

  // Regression: coming back to the latest version by a link or the back button kept the last choice in the list.
  it("shows the version of the page in the list again when the page changes under it, on the same element", () => {
    const { rerender } = render(<ReleaseNotes release={OLD} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const select = screen.getByRole("combobox", { name: "Choisir une version" })
    expect(select).toHaveValue("1.0.0-beta.1")
    // A choice made, then the page changes: the list follows the page.
    fireEvent.change(select, { target: { value: "2.0.0" } })
    expect(select).toHaveValue("2.0.0")
    rerender(<ReleaseNotes release={NEW} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const after = screen.getByRole("combobox", { name: "Choisir une version" })
    expect(after).toHaveValue("2.1.0")
    // Not remounted: a keyboard user who confirmed with Enter keeps the focus on the list.
    expect(after).toBe(select)
  })

  it("shows the latest version in the list when the page is the latest", () => {
    render(<ReleaseNotes release={NEW} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    expect(screen.getByRole("combobox", { name: "Choisir une version" })).toHaveValue("2.1.0")
  })

  it("stays on the page when the version chosen is the one shown", () => {
    render(<ReleaseNotes release={MID} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    fireEvent.change(screen.getByRole("combobox", { name: "Choisir une version" }), { target: { value: "2.0.0" } })
    expect(push).not.toHaveBeenCalled()
  })

  it("links every version in the list, the latest by the plain address, the current one unlinked", () => {
    render(<ReleaseNotes release={MID} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const nav = screen.getByRole("navigation", { name: "Toutes les versions" })
    expect(within(nav).getByRole("link", { name: "Version 2.1.0" })).toHaveAttribute("href", "/nouveautes")
    expect(within(nav).getByRole("link", { name: "Version 1.0.0-beta.1" })).toHaveAttribute("href", "/nouveautes?version=1.0.0-beta.1")
    expect(within(nav).queryByRole("link", { name: "Version 2.0.0" })).toBeNull()
    expect(within(nav).getByText("Version 2.0.0")).toHaveAttribute("aria-current", "page")
  })

  it("links the version just older and the one just newer, and none past either end", () => {
    const { unmount } = render(<ReleaseNotes release={MID} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const others = screen.getByRole("navigation", { name: "Autres versions" })
    expect(within(others).getByRole("link", { name: /Version plus ancienne.*Version 1.0.0-beta.1/ })).toHaveAttribute("href", "/nouveautes?version=1.0.0-beta.1")
    expect(within(others).getByRole("link", { name: /Version plus récente.*Version 2.1.0/ })).toHaveAttribute("href", "/nouveautes")
    unmount()
    render(<ReleaseNotes release={NEW} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const first = screen.getByRole("navigation", { name: "Autres versions" })
    expect(within(first).queryByRole("link", { name: /Version plus récente/ })).toBeNull()
    expect(within(first).getByRole("link", { name: /Version plus ancienne/ })).toBeInTheDocument()
  })

  // Regression: the prose margin of the list items was dropped at the top of the second column
  // only, which started about 7 px higher than the first.
  it("spaces the two-column list of versions by padding, so both columns start level", () => {
    render(<ReleaseNotes release={NEW} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    const list = within(screen.getByRole("navigation", { name: "Toutes les versions" })).getByRole("list")
    expect(list.className).toContain("sm:columns-2")
    expect(list.className).toContain("[&>li]:my-0")
    expect(list.className).toContain("[&>li]:py-1")
    expect(list.querySelector("li")).toHaveClass("break-inside-avoid")
  })

  it("ends the version with a link back to the list of versions", () => {
    render(<ReleaseNotes release={NEW} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    expect(screen.getByRole("link", { name: "Retour à la liste des versions" })).toHaveAttribute("href", "#toutes-les-versions")
  })

  it("links the full changelog, features and documentation", () => {
    render(<ReleaseNotes release={NEW} allVersions={ALL} fullChangelogUrl={CHANGELOG} />)
    expect(screen.getByRole("link", { name: "journal complet des versions sur GitHub" })).toHaveAttribute("href", CHANGELOG)
    expect(screen.getByRole("link", { name: "fonctionnalités" })).toHaveAttribute("href", "/fonctionnalites")
    expect(screen.getByRole("link", { name: "documentation" })).toHaveAttribute("href", "/doc")
  })

  it("says so when there is no released version, without a form or a list", () => {
    render(<ReleaseNotes release={null} allVersions={[]} fullChangelogUrl={CHANGELOG} />)
    expect(screen.getByText("Aucune version publiée pour le moment.")).toBeInTheDocument()
    expect(screen.queryByRole("navigation")).toBeNull()
    expect(screen.queryByRole("combobox")).toBeNull()
  })
})

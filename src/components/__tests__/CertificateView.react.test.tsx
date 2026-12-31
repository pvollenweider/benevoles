/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup, within, waitFor } from "@/i18n/testing-render"
import CertificateView from "../admin/CertificateView"
import type { HourEntry } from "@/lib/volunteer-hours"

// Volunteer certificate (#556): form, on-screen warning and the printable document on one page.
const entry = (over: Partial<HourEntry> = {}): HourEntry => ({
  registrationId: "reg-1",
  eventId: "event-1",
  eventTitle: "Fête du village",
  shiftId: "shift-1",
  roleName: "Bar",
  label: "Bar",
  localDate: "2026-05-02",
  minutes: 240,
  attested: true,
  endedEarly: false,
  ...over,
})

const period = { from: "2025-05-01", to: "2026-05-31" }

describe("CertificateView", () => {
  beforeEach(() => vi.stubGlobal("print", vi.fn()))
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("renders a real heading and a table with a caption and th scope for the per-event lines", () => {
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.getByRole("heading", { level: 1, name: "Attestation de bénévolat" })).toBeInTheDocument()
    const table = screen.getByRole("table")
    expect(within(table).getByText(/Détail par événement/)).toBeInTheDocument()
    for (const col of ["Événement", "Postes", "Créneaux", "Heures attestées"]) {
      expect(within(table).getByRole("columnheader", { name: col })).toBeInTheDocument()
    }
    // No participation ended before the end: the table is exactly as before this PR, with no
    // extra column, and scrolls in its own region instead of widening the page (#1141).
    expect(within(table).queryByRole("columnheader", { name: /terminées avant la fin/ })).toBeNull()
    expect(table.parentElement).toHaveClass("overflow-x-auto")
    expect(table.parentElement).toHaveClass("print:overflow-visible")
  })

  it("always says that places outside volunteering are left out, even with no shift to show (#1929)", () => {
    const sentence = "Les créneaux tenus hors bénévolat (emploi, stage, service civique) ne figurent pas sur cette attestation."
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.getByText(sentence)).toBeInTheDocument()
    cleanup()
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.getByText("Aucun créneau de bénévolat confirmé sur cette période.")).toBeInTheDocument()
    expect(screen.getByText(sentence)).toBeInTheDocument()
  })

  it("shows attested hours only by default, and labels planned hours separately once the checkbox is checked", () => {
    const planned = entry({ registrationId: "reg-2", attested: false, shiftId: "shift-2" })
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry(), planned]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.queryByRole("columnheader", { name: /prévues/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("checkbox", { name: /Inclure les heures prévues/ }))
    expect(screen.getByRole("columnheader", { name: /prévues/ })).toBeInTheDocument()
  })

  // Parallel shifts (#986): the total is the union, and the document says why it is below the rows.
  it("counts parallel time once in the total and says so, only when there is some", () => {
    const h = 3_600_000
    const at = (hour: number) => Date.UTC(2026, 4, 2, hour)
    const parallel = [
      entry({ registrationId: "r1", shiftId: "s1", roleName: "Buvette", label: "Buvette", minutes: 240, startMs: at(8), endMs: at(8) + 4 * h }),
      entry({ registrationId: "r2", shiftId: "s2", roleName: "Secours", label: "Secours", minutes: 480, startMs: at(7), endMs: at(7) + 8 * h }),
    ]
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={parallel} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    const total = screen.getByRole("rowheader", { name: "Total" }).closest("tr")!
    expect(within(total).getByText("8 h")).toBeInTheDocument()
    expect(screen.getByText(/Certains créneaux se sont déroulés en même temps .* compté qu'une fois dans les heures/)).toBeInTheDocument()
    cleanup()
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.queryByText(/se sont déroulés en même temps/)).not.toBeInTheDocument()
  })

  it("shows the note only for time the document counts: an unattested parallel shift needs the planned hours", () => {
    const h = 3_600_000
    const at = (hour: number) => Date.UTC(2026, 4, 2, hour)
    const mixed = [
      entry({ registrationId: "r1", shiftId: "s1", minutes: 240, startMs: at(8), endMs: at(8) + 4 * h }),
      entry({ registrationId: "r2", shiftId: "s2", roleName: "Secours", label: "Secours", minutes: 480, attested: false, startMs: at(7), endMs: at(7) + 8 * h }),
    ]
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={mixed} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.queryByText(/se sont déroulés en même temps/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("checkbox", { name: /Inclure les heures prévues/ }))
    expect(screen.getByText(/se sont déroulés en même temps/)).toBeInTheDocument()
  })

  it("counts an early departure apart, names it after the total and never warns about a missing presence (#1141)", () => {
    const leftEarly = entry({ registrationId: "reg-2", eventId: "event-2", eventTitle: "Marché", shiftId: "shift-2", attested: false, endedEarly: true })
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry(), leftEarly]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    const sentence = "1 participation terminée avant la fin n'est pas comptée dans les heures attestées."
    const shown = screen.getByText(sentence)
    // Real text, directly after the table's total, before the signature, and printed too.
    expect(shown).toHaveClass("text-gray-700")
    expect(shown.className).not.toMatch(/print:hidden|sr-only/)
    const table = screen.getByRole("table")
    expect(table.compareDocumentPosition(shown) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // It is not in the warning about shifts without a recorded presence.
    expect(screen.queryByText(/n'a pas de présence enregistrée/)).toBeNull()
    // A clear column header: a bare number between two hours columns could be read as hours.
    expect(within(table).getByRole("columnheader", { name: "Participations terminées avant la fin" })).toBeInTheDocument()
    // The event's attested column says nothing was attested, but the count column says 1.
    const row = screen.getByText("Marché").closest("tr")!
    const cells = within(row).getAllByRole("cell")
    expect(cells[4]).toHaveTextContent("1")
    // An event with none shows « 0 », never an empty cell, once the column exists.
    const other = within(screen.getByText("Fête du village").closest("tr")!).getAllByRole("cell")
    expect(other[4]).toHaveTextContent("0")
    // The total row carries the count too.
    const total = screen.getByRole("rowheader", { name: "Total" }).closest("tr")!
    const totalCells = within(total).getAllByRole("cell")
    expect(totalCells[2]).toHaveTextContent("1")
  })

  it("says nothing about early departures when there is none", () => {
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.queryByText(/terminée avant la fin/)).toBeNull()
  })

  it("warns, on screen only, about confirmed shifts without a recorded presence", () => {
    const planned = entry({ registrationId: "reg-2", attested: false, shiftId: "shift-2" })
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[planned]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    const warning = screen.getByText(/n'a pas de présence enregistrée/)
    expect(warning.closest("section")).toHaveClass("print:hidden")
  })

  it("says in words when an event has no recorded presence at all, rather than showing zero silently", () => {
    const planned = entry({ attested: false })
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[planned]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.getByText("présences non saisies pour cet événement")).toBeInTheDocument()
  })

  it("escapes the free text and preserves line breaks, never via dangerouslySetInnerHTML", () => {
    const { container } = render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    fireEvent.change(screen.getByLabelText("Texte libre (facultatif)"), { target: { value: "<script>alert(1)</script>\nResponsable buvette" } })
    // No script element was injected: the text is rendered as plain content, never via dangerouslySetInnerHTML.
    expect(container.querySelector("script")).toBeNull()
    const note = container.querySelector("p.whitespace-pre-wrap")!
    expect(note.textContent).toContain("<script>alert(1)</script>")
    expect(note.textContent).toContain("Responsable buvette")
    expect(note.children).toHaveLength(0) // no child element was parsed out of the text
  })

  it("filters the preview by the chosen period without a network request", () => {
    const outOfRange = entry({ registrationId: "reg-old", localDate: "2020-01-01", eventTitle: "Vieux gala" })
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry(), outOfRange]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(screen.getByText("Fête du village")).toBeInTheDocument()
    expect(screen.queryByText("Vieux gala")).not.toBeInTheDocument()
  })

  it("logs generation once, from the explicit button, then opens the print dialog", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: /Générer et imprimer/ }))
    await Promise.resolve()
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/members/vol-1/certificate", { method: "POST" })
    expect(window.print).toHaveBeenCalled()
  })

  it("a fast double click logs and prints only once (aria-disabled doesn't block activation)", async () => {
    let resolveFetch!: (v: unknown) => void
    const fetchMock = vi.fn(() => new Promise((resolve) => { resolveFetch = resolve }))
    vi.stubGlobal("fetch", fetchMock)
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    const button = screen.getByRole("button", { name: /Générer et imprimer/ })
    // Both clicks fire before the fetch resolves: the second must be a no-op (ref guard, not state).
    fireEvent.click(button)
    fireEvent.click(button)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    resolveFetch({ ok: true })
    await Promise.resolve()
    await Promise.resolve()
    expect(window.print).toHaveBeenCalledTimes(1)
  })

  it("marks both period fields invalid and describes the error, only while the range is invalid", () => {
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    const from = screen.getByLabelText("Du")
    const to = screen.getByLabelText("Au")
    expect(from).not.toHaveAttribute("aria-invalid", "true")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()

    fireEvent.change(to, { target: { value: "2020-01-01" } }) // before "from"
    const alert = screen.getByRole("alert")
    expect(from).toHaveAttribute("aria-invalid", "true")
    expect(to).toHaveAttribute("aria-invalid", "true")
    expect(from.getAttribute("aria-describedby")).toBe(alert.id)
    expect(to.getAttribute("aria-describedby")).toBe(alert.id)

    fireEvent.change(to, { target: { value: "2026-12-31" } }) // valid again
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(from).not.toHaveAttribute("aria-invalid", "true")
    expect(from).not.toHaveAttribute("aria-describedby")
  })

  it("announces the period summary after a change, never on first render", async () => {
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    const statusesOnMount = screen.getAllByRole("status").map((el) => el.textContent)
    expect(statusesOnMount.every((t) => !t)).toBe(true)

    fireEvent.click(screen.getByRole("checkbox", { name: /Inclure les heures prévues/ }))
    await waitFor(() => {
      const announced = screen.getAllByRole("status").map((el) => el.textContent).find((t) => t && /créneau/.test(t))
      expect(announced).toBe("1 créneau confirmé, 4 h attestées, du 1er mai 2025 au 31 mai 2026.")
    })
  })

  it("returns focus to the generate button after the print dialog closes, if focus was dropped", async () => {
    render(<CertificateView memberId="vol-1" memberName="Julie Martin" organizationName="Festival" entries={[entry()]} defaultPeriod={period} generatedAt="4 octobre 2026" />)
    const button = screen.getByRole("button", { name: /Générer et imprimer/ })
    fireEvent.click(button)
    await Promise.resolve()
    await Promise.resolve()
    // Simulate what browsers do while the native print dialog is open: focus leaves the page.
    button.blur()
    expect(document.activeElement).not.toBe(button)
    window.dispatchEvent(new Event("afterprint"))
    await new Promise((r) => requestAnimationFrame(r))
    expect(document.activeElement).toBe(button)
  })
})

/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup } from "@/i18n/testing-render"
import RegistrationRow from "../admin/registrations/RegistrationRow"
import type { Registration } from "../admin/registrations/types"

// One row of the registrations table, on its own.
const shift = { id: "s1", roleName: "Bar", label: "Soir", date: "2026-07-04", startTime: "18:00", endTime: "20:00", capacity: 3, registrationCount: 1 }
const reg = (over: Partial<Registration> = {}): Registration => ({
  id: "r1", status: "active", source: "public_form", comment: null, phone: null, createdAt: "2026-06-01T00:00:00.000Z", waitingPosition: null,
  volunteer: { id: "v1", firstName: "Alice", lastName: "Martin", email: "alice@x.ch", phone: null },
  shift, isLeader: false, checkedInAt: null, ...over,
})
const renderRow = (props: Partial<Parameters<typeof RegistrationRow>[0]> = {}) => render(
  <table><tbody><RegistrationRow timeZone="Europe/Zurich" reg={reg()} selected={false} onToggleSelected={() => {}} onDecision={() => {}} answers={[]} workload={[]} {...props} /></tbody></table>,
)

describe("RegistrationRow", () => {
  afterEach(cleanup)

  it("shows the person, the shift and the source, and toggles the selection", () => {
    const onToggleSelected = vi.fn()
    renderRow({ onToggleSelected, answers: [{ label: "Taille", text: "M" }], reg: reg({ isLeader: true, comment: "Par téléphone" }) })
    expect(screen.getByText("Alice Martin")).toBeInTheDocument()
    // The role is said in words, not in a title only a mouse can show (#582).
    expect(screen.getByText(/^Responsable/)).toHaveTextContent("Responsable du poste Bar")
    expect(screen.getByText(/^Responsable/)).not.toHaveAttribute("title")
    expect(screen.getByText("Formulaire")).toBeInTheDocument()
    expect(screen.getByRole("listitem")).toHaveTextContent("Taille : M")
    // The comment says in words that it was typed on the public form, which proves nothing about the person.
    expect(screen.getByText(/Commentaire écrit lors de l.inscription/)).toHaveTextContent("« Par téléphone »")
    fireEvent.click(screen.getByLabelText("Sélectionner l'inscription de Alice Martin, Bar, Soir, samedi 4 juillet, de 18h à 20h"))
    expect(onToggleSelected).toHaveBeenCalledTimes(1)
  })

  it("says a place held outside volunteering, on the row and in the selection's name (#1929)", () => {
    renderRow({ reg: reg({ outsideVolunteering: true }) })
    expect(screen.getByText("Hors bénévolat")).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: /de 18h à 20h, hors bénévolat$/ })).toBeInTheDocument()
    cleanup()
    renderRow()
    expect(screen.queryByText("Hors bénévolat")).toBeNull()
  })

  // SEC-003: a phone typed on the public form proves nothing about the person, so the organiser reads
  // where it comes from, in words, and sees the profile's number beside it when they differ.
  it("says in words that a sign-up phone is not verified, and shows the profile's number beside it", () => {
    renderRow({ reg: reg({ phone: "079 111 22 33", volunteer: { id: "v1", firstName: "Alice", lastName: "Martin", email: "alice@x.ch", phone: "079 222 33 44" } }) })
    expect(screen.getByText(/079 111 22 33/)).toHaveTextContent("non vérifié")
    expect(screen.getByText(/079 222 33 44/)).toHaveTextContent("Numéro de la fiche membre")
  })

  it("shows one plain line when the sign-up phone is the profile's own number", () => {
    renderRow({ reg: reg({ phone: "+41 79 222 33 44", volunteer: { id: "v1", firstName: "Alice", lastName: "Martin", email: "alice@x.ch", phone: "079 222 33 44" } }) })
    expect(screen.getByText(/79 222 33 44/)).not.toHaveTextContent("non vérifié")
    expect(screen.queryByText(/Numéro de la fiche membre/)).toBeNull()
  })

  it("does not flag a phone an organiser typed", () => {
    renderRow({ reg: reg({ source: "admin_manual", phone: "079 111 22 33" }) })
    expect(screen.getByText(/079 111 22 33/)).not.toHaveTextContent("non vérifié")
  })

  // Review of #555: the volunteer cell holds the email, decisions, answers and warnings; as a row
  // header, screen readers re-read all of it on every vertical move. Column headers suffice.
  it("keeps the volunteer cell a plain cell", () => {
    renderRow()
    expect(screen.queryByRole("rowheader")).toBeNull()
    expect(screen.getAllByText(/Alice Martin/)[0].closest("td")).not.toBeNull()
  })

  it("offers the decision on a request, named for screen readers", () => {
    const onDecision = vi.fn()
    renderRow({ onDecision, reg: reg({ status: "requested" }) })
    fireEvent.click(screen.getByRole("button", { name: "Accepter la demande de Alice Martin pour Bar, Soir, samedi 4 juillet, de 18h à 20h" }))
    expect(onDecision).toHaveBeenLastCalledWith("accept")
    fireEvent.click(screen.getByRole("button", { name: "Refuser la demande de Alice Martin pour Bar, Soir, samedi 4 juillet, de 18h à 20h" }))
    expect(onDecision).toHaveBeenLastCalledWith("refuse")
  })

  it("shows only the workload warnings that involve this row's shift, and the waiting position", () => {
    const n = (key: string, shiftIds: string[]) => ({ key, fact: { kind: "warning" as const, warning: { kind: "daily" as const, day: "2026-07-04", minutes: 600, shiftIds } }, shiftIds })
    const { unmount } = renderRow({ workload: [n("a", ["s1"]), n("b", ["s9"])] })
    expect(screen.getAllByText(/Charge élevée/)).toHaveLength(1)
    expect(screen.getByText(/Samedi 4 juillet : 10 h de créneaux dans la journée\./)).toBeInTheDocument()
    unmount()
    renderRow({ reg: reg({ status: "waiting", waitingPosition: 2 }), workload: [n("a", ["s1"])] })
    expect(screen.queryByText(/Charge élevée/)).toBeNull()
    expect(screen.getByText("position 2")).toBeInTheDocument()
  })

  // #1171: on a protected event, a limit the event enforces, on a request too.
  it("says « Limite dépassée » on a protected event, a pending request included", () => {
    const finding = { rule: "event" as const, serviceDay: null, start: null, end: null, minutes: 1800, limit: 1440, shiftIds: ["s1"], scope: "personal" as const }
    const notice = { key: "k", fact: { kind: "finding" as const, finding, policy: { timeZone: "Europe/Zurich" } }, shiftIds: ["s1"] }
    const { unmount } = renderRow({ workload: [notice], workloadBlocks: true })
    expect(screen.getByText(/Limite dépassée/)).toBeInTheDocument()
    // The organiser reads about the person, where the person reads « Ta limite personnelle ».
    expect(screen.getByText(/Sur tout l'événement : 30 h de missions\. La limite personnelle de cette personne est de 24 h\./)).toBeInTheDocument()
    expect(screen.queryByText(/Charge élevée/)).toBeNull()
    unmount()
    renderRow({ reg: reg({ status: "requested" }), workload: [notice], workloadBlocks: true })
    expect(screen.getByText(/Limite dépassée/)).toBeInTheDocument()
  })

  // #582: everything a screen reader reads in the row is in words.
  it("reads the shift in words: no « · », dash or « # », and no title", () => {
    const { container } = renderRow({ reg: reg({ status: "waiting", waitingPosition: 3, isLeader: true }) })
    expect(screen.getByText("Bar, Soir")).toBeInTheDocument()
    expect(screen.getByText("sam. 4 juil., de 18h à 20h")).toBeInTheDocument()
    expect(screen.getByText("position 3")).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/[·–—#]/)
    expect(container.querySelector("[title]")).toBeNull()
  })

  it("names the decisions with the shift and its time in words", () => {
    renderRow({ reg: reg({ status: "requested", shift: { ...shift, startTime: "10:00", endTime: "12:00" } }) })
    for (const action of ["Accepter", "Refuser"]) {
      const name = screen.getByRole("button", { name: new RegExp(`^${action} `) }).textContent ?? ""
      expect(name).toContain(", de 10h à 12h")
      expect(name).not.toMatch(/[·–—]/)
    }
  })

  it("tells apart two rows of the same person by their checkbox names", () => {
    render(
      <table><tbody>
        <RegistrationRow timeZone="Europe/Zurich" reg={reg()} selected={false} onToggleSelected={() => {}} onDecision={() => {}} answers={[]} workload={[]} />
        <RegistrationRow timeZone="Europe/Zurich" reg={reg({ id: "r2", shift: { ...shift, id: "s2", label: "Bar", startTime: "22:00", endTime: "02:00" } })} selected={false} onToggleSelected={() => {}} onDecision={() => {}} answers={[]} workload={[]} />
      </tbody></table>,
    )
    const names = screen.getAllByRole("checkbox").map((c) => c.getAttribute("id")).map((id) => document.querySelector(`label[for="${id}"]`)?.textContent?.trim())
    expect(names).toEqual([
      "Sélectionner l'inscription de Alice Martin, Bar, Soir, samedi 4 juillet, de 18h à 20h",
      "Sélectionner l'inscription de Alice Martin, Bar, samedi 4 juillet, de 22h à 2h, jusqu'au lendemain",
    ])
    expect(screen.getByRole("checkbox", { name: /de 22h à 2h, jusqu'au lendemain$/ })).toBeInTheDocument()
  })

  // The « absent » state (#1141).
  it("shows « Absent » for a confirmed person marked absent: amber, with a sign of its own, never red", () => {
    renderRow({ reg: reg({ attendanceStatus: "absent" }) })
    const badge = screen.getByText("Absent")
    expect(badge.className).toMatch(/bg-amber-100/)
    expect(badge.className).toMatch(/text-amber-900/)
    expect(badge.className).not.toMatch(/red-|dark:/)
    const sign = badge.querySelector("[aria-hidden='true']")!
    expect(sign).toHaveTextContent("✗")
    expect(sign).not.toHaveTextContent("✓")
    expect(screen.queryByText(/Présent/)).toBeNull()
  })

  it("shows « Présent » and never « Absent » for someone checked in; neither for someone expected", () => {
    const { unmount } = renderRow({ reg: reg({ checkedInAt: "2026-07-04T08:05:00.000Z" }) })
    expect(screen.getByText(/Présent/)).toBeInTheDocument()
    expect(screen.queryByText("Absent")).toBeNull()
    unmount()
    renderRow()
    expect(screen.queryByText(/Présent/)).toBeNull()
    expect(screen.queryByText("Absent")).toBeNull()
  })

  it("announces the check-in time in the organisation's time zone", () => {
    const checkedIn = reg({ checkedInAt: "2026-07-04T08:05:00.000Z" })
    const { unmount } = renderRow({ reg: checkedIn, timeZone: "Europe/Zurich" })
    expect(screen.getByText("depuis 10:05")).toHaveClass("sr-only")
    unmount()

    renderRow({ reg: checkedIn, timeZone: "Africa/Abidjan" })
    expect(screen.getByText("depuis 08:05")).toHaveClass("sr-only")
  })

  it("a row with both a check-in and « absent » (rolling deployment) shows « Présent », never « Absent »", () => {
    renderRow({ reg: reg({ checkedInAt: "2026-07-04T08:05:00.000Z", attendanceStatus: "absent" }) })
    expect(screen.getByText(/Présent/)).toBeInTheDocument()
    expect(screen.queryByText("Absent")).toBeNull()
  })

  it("shows « Parti avant la fin » for someone who came and left: blue pair, arrow, never the amber of an absence", () => {
    renderRow({ reg: reg({ checkedInAt: "2026-07-04T08:05:00.000Z", attendanceStatus: "left_early" }) })
    const badge = screen.getByText("Parti avant la fin")
    expect(badge.className).toMatch(/bg-blue-100/)
    expect(badge.className).toMatch(/text-blue-700/)
    expect(badge.className).not.toMatch(/amber-|purple-|red-|dark:/)
    const glyph = badge.querySelector("[aria-hidden='true']")!
    expect(glyph).toHaveTextContent("→")
    expect(glyph).not.toHaveTextContent("↩")
    expect(screen.queryByText(/Présent/)).toBeNull()
    expect(screen.queryByText("Absent")).toBeNull()
  })

  it("shows no attendance badge on a registration that is not confirmed", () => {
    renderRow({ reg: reg({ status: "cancelled", attendanceStatus: "absent" }) })
    expect(screen.queryByText("Absent")).toBeNull()
  })
})

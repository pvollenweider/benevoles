/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, expect, it } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render } from "@testing-library/react"
import DayTimeline from "@/components/DayTimeline"
import ShiftDayList from "@/components/ShiftDayList"
import { MonthPicker } from "@/components/public/MonthPicker"
import { RegistrantWordProvider } from "@/components/public/RegistrantWordContext"
import ShiftRow from "@/components/public/ShiftRow"
import { answerNote, type HeldKind, type TimelineShift } from "@/lib/public-timeline"
import { shiftDetails } from "@/lib/shift-details"
import type { ShiftRosterEntry } from "@/lib/shift-roster"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn, textsOf } from "../testing"

// The schedule of the event page (#648): every state in the pseudo-language.

afterEach(cleanup)

const shift = (id: string, over: Partial<TimelineShift> = {}): TimelineShift => ({
  id, roleName: "Buvette", label: "Buvette", startTime: "10:00", endTime: "12:00", status: "open", capacity: 5, registered: 2, spotsLeft: 3, ...over,
})
const full = { status: "full", registered: 5, spotsLeft: 0 }
const shifts = [
  shift("open"),
  shift("night", { label: "Caisse", startTime: "22:00", endTime: "02:00", minAge: 16, requiresApproval: true, reservedAnswer: { questionId: "q", questionLabel: "Permis", answers: ["Voiture", "Vélo"] } }),
  shift("full", full), shift("queue", { ...full, waitlistEnabled: true }), shift("closed", { status: "closed" }), shift("ended", { status: "ended" }),
  shift("selected"), shift("selectedQueue", { ...full, waitlistEnabled: true }), shift("conflict"), shift("conflictQueue", { ...full, waitlistEnabled: true }), shift("reserved"),
  shift("active"), shift("requested"), shift("waiting"), shift("offered"),
  shift("limit", { roleName: "Scène", label: "Scène", sectorId: "nord" }),
]
const entry = (names: string[], othersCount: number, own = false) => ({ names, othersCount, own }) as ShiftRosterEntry
const view = {
  shifts,
  shows: [{ name: "Opéra", date: "2026-07-04", startTime: "20:00", endTime: "21:30" }],
  selected: new Set(["selected", "selectedQueue"]),
  held: new Map<string, HeldKind>([["active", "active"], ["requested", "requested"], ["waiting", "waiting"], ["offered", "offered"]]),
  conflicts: new Set(["conflict", "conflictQueue"]),
  reservedShiftIds: new Set(["reserved"]),
  limitReachedRoles: new Map([["Scène", 2]]),
  sectors: [{ id: "nord", name: "Nord" }],
  dayLabel: "samedi 4 juillet",
  onToggle: () => {},
}
const roster = new Map([["open", entry(["Aline M.", "Luc D."], 2)], ["night", entry(["Aline M.", "Luc D."], 0)], ["full", entry([], 1)], ["active", entry([], 0, true)]])
const details = new Map([["open", shiftDetails({ description: "Servir", locationDetails: "Entrée B", instructions: "Gilet" })!]])
/** What people wrote, dates and hours; and the labels of ShiftInfoList, shared with pages still in French. */
const known = ["Buvette", "Caisse", "Scène", "Nord", "Opéra", "Permis", "Voiture", "Vélo", "Aline M.", "Aline\u00a0M.", "Luc D.", "Luc\u00a0D.", "Servir", "Entrée B", "Gilet", "samedi 4 juillet", "juin 2026", "juillet 2026", "Juin 2026", "Juillet 2026", "Lieu", "À savoir"]
const hoursOut = (found: string[]) => found.filter((text) => /\p{L}/u.test(text.replace(/\d{2}h(\d{2})?/g, "")
  .replace(/^aria-label: /, "").replace(new RegExp(known.join("|"), "g"), "")))
const outside = () => hoursOut(textsOutsideCatalogue(known))

describe("the schedule, outside the catalogue", () => {
  for (const locked of [false, true]) for (const extras of [{}, { roster }, { details }, { roster, details }]) {
    const name = `${locked ? "closed" : "open"}, ${Object.keys(extras).join(" and ") || "alone"}`
    it(`timeline ${name}: nothing`, () => {
      const { container } = render(<DayTimeline {...view} {...extras} locked={locked} shortShifts />, { wrapper: textsIn("fr-x-pseudo") })
      expect(outside()).toEqual([])
      for (const bar of container.querySelectorAll("[data-shift-id]")) {
        fireEvent.click(bar)
        expect(outside(), bar.getAttribute("data-shift-id")!).toEqual([])
      }
    })
    it(`list ${name}: nothing`, () => {
      const { container } = render(<ShiftDayList {...view} {...extras} locked={locked} />, { wrapper: textsIn("fr-x-pseudo") })
      for (const b of container.querySelectorAll("[aria-expanded]")) fireEvent.click(b)
      expect(outside()).toEqual([])
    })
  }
  it("months: nothing", () => {
    render(<MonthPicker months={[{ key: "6", label: "juin 2026", days: [1] }, { key: "7", label: "juillet 2026", days: [1, 2] }]} current="6" onChoose={() => {}} />, { wrapper: textsIn("fr-x-pseudo") })
    expect(outside()).toEqual([])
  })
  it("chosen and held shifts: nothing", () => {
    render(<>
      {shifts.map((s) => <ShiftRow key={s.id} shift={{ ...s, date: "2030-07-06", minAge: s.minAge ?? null, waitlistEnabled: !!s.waitlistEnabled }} registered={false} selected onCancel={() => {}} onRemove={() => {}} />)}
      {["active", "requested", "waiting", "offered"].map((status) => <ShiftRow key={status} shift={{ ...shifts[0], date: "2030-07-06", minAge: null, waitlistEnabled: false }} registered status={status} selected={false} onCancel={() => {}} onRemove={() => {}} />)}
      {[undefined, "/my/x"].map((href) => <ShiftRow key={href ?? ""} shift={{ ...shifts[0], date: "2030-07-06", minAge: null, waitlistEnabled: false }} registered cancellable={false} personalHref={href} newTab selected={false} onCancel={() => {}} onRemove={() => {}} />)}
    </>, { wrapper: textsIn("fr-x-pseudo") })
    expect(outside()).toEqual([])
  })
  it("follows the organisation's word", () => {
    const { container } = render(<RegistrantWordProvider value="membre"><ShiftDayList {...view} roster={roster} /></RegistrantWordProvider>, { wrapper: textsIn("fr") })
    expect(container).toHaveTextContent("et 2 autres membres")
    expect(container.textContent).not.toMatch(/bénévole/)
  })
})

describe("the bars' names", () => {
  // WCAG 2.5.3: the state word comes from the same message as the name, so it holds in any language.
  it.each(["fr", "fr-x-pseudo"] as const)("contain the state word they show (%s)", (locale) => {
    const { container } = render(<DayTimeline {...view} />, { wrapper: textsIn(locale) })
    const t = textsOf("eventSchedule", locale)
    const bar = (id: string) => container.querySelector(`[data-shift-id="${id}"]`)!
    for (const [id, word] of [["full", "full"], ["closed", "closed"], ["ended", "ended"], ["reserved", "reserved"], ["selectedQueue", "waiting"], ["conflictQueue", "full"]] as const) {
      expect(bar(id).textContent, id).toContain(t(`word.${word}`))
      expect(bar(id).getAttribute("aria-label"), id).toContain(t(`word.${word}`))
    }
  })
})

describe("sentences shared with parts not converted yet", () => {
  const t = textsOf("eventSchedule")
  it("stay the same", () => {
    const which = { shift: "Bar", day: "samedi 6 juillet", time: "de 10h à 12h" }
    for (const status of ["active", "requested", "waiting", "offered"] as const) expect(t(`row.withdraw.${status}`, which)).toBe(textsOf("withdrawal")(`${status}.name`, which))
    const reservedAnswer = { questionLabel: "Véhicules", answers: ["Voiture", "Vélo", "Moto"] }
    expect(answerNote({ reservedAnswer }, t)).toBe("Réponse requise : Véhicules, Voiture ou Vélo ou Moto")
  })
})

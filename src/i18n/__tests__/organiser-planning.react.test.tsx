/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, expect, it, vi } from "vitest"
import type { ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import EventShareLink from "@/components/admin/EventShareLink"
import RecurrenceList from "@/components/admin/RecurrenceList"
import SectorLeadersManager from "@/components/admin/SectorLeadersManager"
import ShiftRecurrenceForm from "@/components/admin/ShiftRecurrenceForm"
import ShiftSeriesForm from "@/components/admin/ShiftSeriesForm"
import ShiftShareButton from "@/components/admin/ShiftShareButton"
import ShiftsManager from "@/components/admin/ShiftsManager"
import type { RawShift } from "@/components/admin/shifts/types"
import { textsIn } from "../testing"
import { outside, PSEUDO } from "./organiser-texts"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/admin/events/e1/shifts" }))

// The organisers' planning (#1981), in the pseudo-language: a text without brackets is not in the catalogue.
const shift: RawShift = { id: "s1", roleName: "Bar", label: "Bar", date: "2031-07-04", startTime: "10:00", endTime: "12:00", capacity: 2, minVolunteers: 1, status: "open", registrationCount: 1, displayOrder: 0 }
const rule = { id: "r1", label: "Bar", weekdays: [3], everyWeeks: 1, monthWeeks: [], fromDate: "2031-07-01", untilDate: "2031-07-31", startTime: "10:00", endTime: "12:00", slotMinutes: 120 }
const sectors = [{ id: "z1", name: "Nord", displayOrder: 0, archivedAt: null }, { id: "z2", name: "Sud", displayOrder: 1, archivedAt: "2031-01-01" }]
const names = ["Bar", "Nord", "Sud", "Alix", "a@x.ch"]
/** Dates, and sentences put together by shifts-admin.ts, sectors.ts and shift-editor-form.ts. */
const prepared = [
  "vendredi 4 juillet", "10h–12h, 1/2 inscrit, minimum atteint, modifier", "10h–12h · 1/2 inscrit · minimum atteint", "1/2 inscrit · minimum atteint",
  "de 10h à 12h, 1 inscrit sur 2, minimum atteint", "11h", "13h", "1 poste", "0 poste", "À remplir : le poste, l'heure de début et l'heure de fin.",
]
const show = (ui: ReactNode) => render(ui, { wrapper: textsIn(PSEUDO) })
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0])

Element.prototype.scrollIntoView = vi.fn()
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const planning = (withSectors: boolean) => (
  <ShiftsManager eventId="e1" eventStartDate="2031-07-04" eventEndDate="2031-07-04" initialShifts={[shift]}
    initialSectors={withSectors ? { enabled: true, adoptedAt: "2031-01-01", sectors } as never : undefined} />
)

it.each([false, true])("the planning has no text outside the catalogue, panel by panel (sectors: %s)", (withSectors) => {
  show(planning(withSectors))
  const seen: Record<string, string[]> = { timeline: outside([...prepared, ...names]) }
  for (const [panel, button] of [["postes", /Gérer les/], ["series", /Créer une série/], ["repeat", /Répéter un créneau/], ["one", /Ajouter un créneau/], ["list", /Liste/]] as const) {
    press(button)
    seen[panel] = outside([...prepared, ...names])
  }
  expect(seen).toEqual({ timeline: [], postes: [], series: [], repeat: [], one: [], list: [] })
})

it.each<[string, ReactNode]>([
  ["the leaders", <SectorLeadersManager key="s" eventId="e1" roleNames={["Bar"]} initialLeaders={[{ id: "l1", roleName: "Bar", name: "Alix", email: "a@x.ch", createdAt: "2031-01-01" }] as never} deletedPostes={["Bar"]} />],
  ["the public link", <EventShareLink key="s" url="https://1.2" />],
])("%s have no text outside the catalogue", (_name, ui) => {
  show(ui)
  expect(outside([...names, "https://"])).toEqual([])
})

it("a rule's change and stop have no text outside the catalogue", () => {
  show(<RecurrenceList recurrences={[rule] as never} shifts={[{ ...shift, recurrenceId: "r1", committed: 1 }] as never} today="2031-07-01" onShiftsChanged={vi.fn()} onShiftsStopped={vi.fn()} onRuleChanged={vi.fn()} onAnnounce={vi.fn()} />)
  const dates = [...names, "vendredi 4 juillet 2031", "mardi 1er juillet 2031", "jeudi 31 juillet 2031"]
  expect(outside(dates)).toEqual([])
  press(/Modifier à partir/)
  expect(outside(dates)).toEqual([])
  press(/Arrêter à partir/)
  expect(outside(dates)).toEqual([])
})

it("the errors of both forms have no text outside the catalogue", () => {
  show(<><ShiftSeriesForm eventId="e1" dates={["2031-07-04"]} existingShifts={[]} onCreated={vi.fn()} onClose={vi.fn()} />
    <ShiftRecurrenceForm eventId="e1" eventStart="2031-07-01" eventEnd="2031-07-31" defaultHolidays="none" existingShifts={[]} onCreated={vi.fn()} onClose={vi.fn()} /></>)
  for (const button of screen.getAllByRole("button", { name: /Créer les créneaux/ })) fireEvent.click(button)
  expect(screen.getAllByText(/Indiquez le poste/).length).toBeGreaterThan(0)
  expect(outside([...prepared, ...names])).toEqual([])
})

it("a shift's link has no text outside the catalogue, ready or refused", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })))
  show(<ShiftShareButton eventId="e1" shiftId="s1" shiftName="Bar" />)
  press(/Partager ce créneau/)
  await screen.findByRole("alert")
  expect(outside([...prepared, ...names])).toEqual([])
})

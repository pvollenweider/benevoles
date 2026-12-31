/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import AddNeedPanel from "@/components/admin/AddNeedPanel"
import DayOfBoard from "@/components/admin/DayOfBoard"
import FrontDeskAccessPanel from "@/components/admin/FrontDeskAccessPanel"
import OpenShiftsFinder from "@/components/admin/OpenShiftsFinder"
import RegistrationsManager from "@/components/admin/RegistrationsManager"
import ReplacementCallPanel from "@/components/admin/ReplacementCallPanel"
import SignOutButton from "@/components/admin/SignOutButton"
import TeamNotesPanel from "@/components/admin/TeamNotesPanel"
import TeamShiftTaskLists from "@/components/admin/TeamShiftTaskLists"
import AdminSeriesSection from "@/components/admin/registrations/AdminSeriesSection"
import MakeLeaderModal from "@/components/admin/registrations/MakeLeaderModal"
import RecentCancellations from "@/components/admin/registrations/RecentCancellations"
import SeriesHandoversPanel from "@/components/admin/registrations/SeriesHandoversPanel"
import ShiftSwapsPanel from "@/components/admin/registrations/ShiftSwapsPanel"
import { textsIn } from "../testing"
import { outside, PSEUDO } from "./organiser-texts"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/admin/events/e1/registrations", useSearchParams: () => new URLSearchParams() }))
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }))

// Registrations, coverage and « Jour J » (#1981), in the pseudo-language: a text without brackets is not in the catalogue.
const names = ["Bar", "Alix Roy", "Alix", "Roy", "a@x.ch", "Bob", "Max Lo", "mot", "Tri"]
const shift = { id: "s1", roleName: "Bar", label: "Bar", date: "2031-07-04", startTime: "10:00", endTime: "12:00", capacity: 3, registrationCount: 1 }
const later = { ...shift, id: "s2", date: "2031-07-05" }
const registration = (id: string, over: object = {}) => ({
  id, status: "active", source: "public_form", comment: "mot", phone: null, createdAt: "2031-06-01T00:00:00.000Z", waitingPosition: null,
  volunteer: { id: `v-${id}`, firstName: "Alix", lastName: "Roy", email: "a@x.ch", phone: null }, shift, isLeader: false, checkedInAt: null, ...over,
})
const swapShift = { ...shift, locationDetails: null, instructions: null }
const show = (ui: ReactNode) => render(ui, { wrapper: textsIn(PSEUDO) })
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0])

Element.prototype.scrollIntoView = vi.fn()
beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 }))) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const requester = { volunteerId: "v1", name: "Alix Roy", shift: swapShift }
const swap = (id: string, status: string) => ({ requestId: id, status, revision: 1, deadline: "2031-07-04T08:00:00.000Z", needsApproval: true, requester, counterpart: { volunteerId: "v2", name: "Max Lo", shift: swapShift }, endMessage: null, updatedAt: "2031-06-01T08:00:00.000Z" })
const handover = (id: string, status: string, endReason: string | null = null) => ({ id, status, holderName: "Alix Roy", recipientName: "Max Lo", recipientEmail: "a@x.ch", roleName: "Bar", startTime: "10:00", endTime: "12:00", transfer: ["2099-03-10"], keptDuringWait: [], lastDay: "2099-03-15", endReason, endedDay: null })
const weekly = { weekdays: [2], everyWeeks: 1, monthWeeks: [] }
const person = { registrationId: "r1", firstName: "Alix", lastName: "Roy", phone: "+41 79 123 45 67", checkedInAt: null }
const board = { inProgress: [{ key: "a", date: "2031-07-04", startTime: "10:00", shifts: [{ ...shift, contactName: "Max Lo", contactPhone: "079", people: [person] }] }], upcoming: [], earlier: [{ key: "b", date: "2031-07-04", startTime: "08:00", shifts: [{ ...shift, id: "s0", contactName: null, contactPhone: null, people: [] }] }], laterCount: 2 }
const access = (id: string, status: string) => ({ id, name: "Alix Roy", email: "a@x.ch", status, endsOn: "2031-07-04", endsOnLabel: "4 juillet 2031" })
const window = { publicStatus: "published", registrationsOpen: true }

/** What each screen shows, and the buttons that open its panels. */
const screens: [string, ReactNode, RegExp[]][] = [
  ["the registrations", <RegistrationsManager key="s" eventId="e1" timeZone="Europe/Zurich" shifts={[shift, later] as never} initialRegistrations={[registration("r1"), registration("r2", { status: "requested", source: "admin_manual" }), registration("r3", { checkedInAt: "2031-07-04T08:00:00.000Z", shift: later })] as never} />, [/Ajouter manuellement/]],
  ["the swaps", <ShiftSwapsPanel key="s" eventId="e1" timeZone="Europe/Zurich" requests={[swap("q1", "approval"), swap("q2", "open"), swap("q3", "applied")] as never} />, [/Valider l'échange/]],
  ["the handovers", <SeriesHandoversPanel key="s" eventId="e1" today="2099-03-01" handovers={[handover("h1", "approval"), handover("h2", "open"), handover("h3", "expired", "approval_expired")] as never} />, [/Valider la passation/]],
  ["the series", <AdminSeriesSection key="s" eventId="e1" initial={{ closed: false, series: [{ id: "k1", person: "Alix Roy", pattern: weekly, roleName: "Bar", startTime: "10:00", endTime: "12:00", untilDay: "2031-06-24", ahead: 3, removable: 2 }], offers: [], offersCapped: false } as never} />, [/Arrêter la série/]],
  ["the cancellations", <RecentCancellations key="s" {...{ eventId: "e1" }} rows={[{ id: "r1", volunteerId: "v1", shiftId: "s1", volunteerName: "Alix Roy", hasEmail: true, shift: "Bar", previousStatus: "requested", cancelled: "Bar", blocked: null }]} />, [/Rétablir/]],
  ["the leader's dialog", <MakeLeaderModal key="s" eventId="e1" volunteerName="Alix Roy" volunteerEmail={null} roleOptions={["Bar", "Tri"]} defaultRole="Bar" onClose={vi.fn()} onDone={vi.fn()} />, []],
  ["the day's board", <DayOfBoard key="s" eventId="e1" board={board as never} today="2031-07-04" refreshedAt="9h" timeZone="Europe/Zurich" registrationWindow={window as never} roles={["Bar"]} />, [/Ajouter un besoin/]],
  ["a need", <AddNeedPanel key="s" eventId="e1" today="2031-07-04" timeZone="Europe/Zurich" event={window as never} roles={["Bar"]} board={{ inProgress: [], upcoming: [], earlier: [], laterCount: 0 }} reloadBoard={vi.fn()} onCreated={vi.fn(() => "")} announce={vi.fn()} />, [/Ajouter un besoin/, /Ajouter le créneau/]],
  ["the front desk", <FrontDeskAccessPanel key="s" eventId="e1" initialAccesses={[access("a1", "active"), access("a2", "invitation_sent"), access("a3", "revoked"), access("a4", "expired")] as never} />, [/Inviter/, /Révoquer/]],
  ["the notes", <TeamNotesPanel key="s" eventId="e1" orgName="Tri" timeZone="Europe/Zurich" postes={["Bar"]} initialNotes={[{ id: "1", roleName: "Bar", text: "mot", author: "Alix", createdAt: "2031-01-05T13:05:00Z", byOrganisation: false }, { id: "2", roleName: "Bar", text: "mot", author: "Tri", createdAt: "2031-01-05T13:05:00Z", byOrganisation: true }] as never} />, [/Supprimer/]],
  ["the search", <OpenShiftsFinder key="s" eventId="e1" shifts={[{ ...shift, placesLeft: 2, reservedTags: [] }] as never} eventShifts={[shift]} members={[{ id: "m", firstName: "Alix", lastName: "Roy", hasEmail: true, active: true, tags: ["Tri"] }]} registrations={[]} invites={[]} declines={[]} tags={["Tri"]} initialShiftIds={["s1"]} today="2031-07-04" timeZone="Europe/Zurich" />, [/Tout cocher/, /Voir l'aperçu/]],
  ["the call", <ReplacementCallPanel key="s" eventId="e1" poolSize={2} timeZone="Europe/Zurich" initialShiftId="s1" shifts={[{ id: "s1", label: "Bar", day: "Bar", shortDay: "Bar", hours: "Bar", placesLeft: 1, requiresApproval: false, waitlist: false, lastCall: null, recipients: [{ id: "a", name: "Alix Roy" }], leftOut: [{ id: "b", name: "Max Lo", reason: "declined" }] }]} />, [/Voir l'aperçu/]],
  ["the sign-out", <SignOutButton key="s" />, []],
]

/** Dates, and sentences put together by the shared modules (day-of.ts, open-shifts.ts, series-handover-admin-copy.ts…). */
const prepared = [
  "0 présent sur 1 attendu",
  "1 date passerait à Max Lo, le mardi 10 mars.",
  "1 place libre",
  "3 inscriptions affichées",
  "Alix Roy a proposé sa série à a@x.ch. En attente de sa réponse jusqu'au dimanche 15 mars.",
  "Alix Roy passe sa série à Max Lo (a@x.ch)",
  "Alix Roy passe ses 1 date à Max Lo. Toutes les règles d'inscription sont vérifiées à nouveau, puis la passation se fait.",
  "Alix Roy, chaque mardi, Bar 10:00–12:00, jusqu'au 24 juin 2031, 3 dates à venir",
  "Marquer présent, Alix Roy",
  "Bar, le mardi, de 10:00 à 12:00",
  "Bar, le mardi, de 10:00 à 12:00.",
  "Bar, vendredi 4 juillet, 10:00 à 12:00 (1)",
  "Bar, vendredi 4 juillet, 10:00 à 12:00 (2)",
  "Bar, vendredi 4 juillet, 10:00 à 12:00 (3)",
  "Ce que les bénévoles d'un poste se laissent d'un créneau à l'autre, et ce que vous leur écrivez. Un mot est effacé après 90 jours.",
  "Commencé à 8h",
  "de 10:00 à 12:00",
  "Depuis 10h",
  "dimanche 5 janvier à 14h05",
  "Il manque 2 personnes.",
  "Il manque 3 personnes.",
  "La demande de Alix Roy sur « Bar » revient, en attente de votre réponse.",
  "Mis à jour à 9h.",
  "Plus aucune date ne sera ajoutée pour Alix Roy. 3 dates à venir restent dans ses créneaux.",
  "Retirer aussi ses 2 dates à venir (la personne est prévenue par email)",
  "Rétablir l'inscription de Alix Roy ?",
  "sam. 5 juil., de 10h à 12h",
  "ven. 4 juil., de 10h à 12h",
  "ven. 4 juil.",
  "À décider au plus tard le dimanche 15 mars, sinon la passation n'a pas lieu.",
  "Étiquettes : Tri",
]

it.each(screens)("%s has no text outside the catalogue, panel by panel", (_name, ui, buttons) => {
  show(ui)
  const left = () => outside([...prepared, ...names])
  const seen = [left()]
  for (const button of buttons) { press(button); seen.push(left()) }
  expect(seen).toEqual(seen.map(() => []))
})

it("the team's tasks have no text outside the catalogue, a box not saved included", async () => {
  const task = (id: string, done: boolean) => ({ id, label: "mot", done })
  const list = { ...shift, shiftId: "s1", state: "open", opensAt: "2031-07-04T08:00:00.000Z", earlier: false, tasks: [task("t1", false), task("t2", true)] }
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST"
    ? new Response("{}", { status: 500 })
    : new Response(JSON.stringify({ shifts: [list, { ...list, shiftId: "s2", state: "before" }, { ...list, shiftId: "s3", earlier: true }] })))))
  show(<TeamShiftTaskLists url="/api/tasks" timeZone="Europe/Zurich" />)
  fireEvent.click((await screen.findAllByRole("checkbox"))[0])
  await screen.findByText(/Impossible d'enregistrer/)
  expect(outside([...prepared, ...names])).toEqual([])
})

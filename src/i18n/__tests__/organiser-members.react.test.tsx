/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { ComponentProps, ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import AssistantProposalReview from "@/components/admin/AssistantProposalReview"
import AvailabilityManager from "@/components/admin/AvailabilityManager"
import CertificateView from "@/components/admin/CertificateView"
import InviteToEventMenu from "@/components/admin/InviteToEventMenu"
import MemberDuplicatesManager from "@/components/admin/MemberDuplicatesManager"
import MemberMergeFlow from "@/components/admin/MemberMergeFlow"
import MembersManager from "@/components/admin/MembersManager"
import ImportModal from "@/components/admin/members/ImportModal"
import MemberAbsences from "@/components/admin/members/MemberAbsences"
import MemberDeleteAction from "@/components/admin/members/MemberDeleteAction"
import MemberEraseAction from "@/components/admin/members/MemberEraseAction"
import { textsIn } from "../testing"
import { outside, PSEUDO } from "./organiser-texts"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), usePathname: () => "/admin/members", useSearchParams: () => new URLSearchParams() }))

// The members, the availability asked for an event and an assistant's proposal (#1981), in the
// pseudo-language: a text without brackets is not in the catalogue.
const names = ["Alix Roy", "Alix", "Roy", "a@x.ch", "b@x.ch", "Max Lo", "Max", "Lo", "Zed", "Bar", "mot", "Tri"]
const show = (ui: ReactNode) => render(ui, { wrapper: textsIn(PSEUDO) })
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0])
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

Element.prototype.scrollIntoView = vi.fn()
beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => json({}, 500))) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const person = { firstName: "Alix", lastName: "Roy", email: "a@x.ch", phone: null, tags: ["Tri"], active: true }
const member = (id: string, over: object = {}) => ({
  ...person, id, hoursTotal: 0, hoursAttested: 0, lastShiftDate: null, lastPresenceDate: "2031-05-02", notes: null, participationsEndedEarly: 2,
  addressStatus: { kind: "ok" }, deletion: { eligible: true }, ...over,
})
const asked = (id: string, over: object = {}) => ({
  ...person, volunteerId: id, state: "complete", answeredDates: 2, answeredAt: "2031-07-01T08:00:00Z", answeredBy: "volunteer", sentAt: "2031-06-01T08:00:00Z", lastRemindedAt: null,
  hasLink: true, reviewReason: "published", revision: 3, outsideMissions: ["mot"], ...over,
})
const overview = {
  dates: ["2031-07-11", "2031-07-12"], timeZone: "Europe/Zurich", counts: { none: 1, partial: 0, complete: 1, unavailable: 0 },
  rows: [asked("v1"), asked("v2", { state: "none", answeredAt: null, reviewReason: null, outsideMissions: [] })],
}
const proposal = {
  event: null, sectors: [{ kind: "created", name: "Zed" }, { kind: "renamed", from: "Zed", to: "Tri" }], rescheduledPeople: 2, questions: [{ label: "mot", details: [] }],
  created: [{ roleName: "Bar", day: "mot", hours: "mot", label: "", capacity: 2, minimum: "mot", sector: "mot", options: [] }],
  edited: [{ shiftId: "s1", heading: "mot", changes: [{ field: "mot", from: "Zed", to: "Tri" }], people: 2, reschedules: true }],
}
const newEvent = { ...proposal, event: { title: "mot", days: "mot", fields: [{ field: "mot", value: "mot" }] } }
const review = (over: object) => ({ eventId: "e1", eventTitle: "mot", proposalId: "p1", revision: 1, digest: "d", clientName: "Zed", moment: "mot", review: proposal, blocked: null, ...over }) as ComponentProps<typeof AssistantProposalReview>
const hours = (id: string, over: object = {}) => ({ registrationId: id, eventId: "e1", eventTitle: "mot", shiftId: id, roleName: "Bar", label: "Bar", localDate: "2031-05-02", minutes: 240, attested: true, endedEarly: false, startsAt: 0, endsAt: 1, ...over })
const pair = { memberIdA: "a", memberIdB: "b", signals: ["name"], score: 6, reasons: ["name"], memberA: { id: "a", firstName: "Alix", lastName: "Roy", active: true }, memberB: { id: "b", firstName: "Max", lastName: "Lo", active: false } }
const year = { from: "2031-01-01", to: "2031-12-31" }

/** What each screen shows, and the buttons that open its panels. */
const screens: [string, ReactNode, RegExp[]][] = [
  ["the members", <MembersManager key="s" initialMembers={[member("a"), member("b", { active: false, addressStatus: { kind: "to_verify", since: "2031-03-01T00:00:00.000Z" } })] as never} allTags={["Tri"]} defaultHoursPeriod={year} duplicatesCount={2} />, [/Nouveau membre/]],
  ["a member's form", <MembersManager key="s" initialMembers={[member("a")] as never} allTags={["Tri"]} defaultHoursPeriod={year} initialEditId="a" />, [/Enregistrer/]],
  ["no member", <MembersManager key="s" initialMembers={[]} allTags={[]} defaultHoursPeriod={year} />, []],
  ["the invitation to an event", <InviteToEventMenu key="s" events={[{ id: "e1", title: "mot", dateLabel: "mot" }, { id: "e2", title: "Zed", dateLabel: "mot" }]} />, [/Inviter/]],
  ["a member's absences", <MemberAbsences key="s" memberId="v1" memberName="Alix Roy" today="2031-03-01" initialAbsences={[]} />, [/absence/, /Voir|Aperçu|Continuer|Vérifier/]],
  ["a deletion", <MemberDeleteAction key="s" memberId="v1" memberName="Alix Roy" deletion={{ eligible: true } as never} />, []],
  ["an erasure done", <MemberEraseAction key="s" memberId="v1" memberName="Zed" erasure={{ kind: "erased", erasedAt: "2031-01-05T10:00:00.000Z" }} timeZone="Europe/Zurich" />, []],
  ["an erasure refused", <MemberEraseAction key="s" memberId="v1" memberName="Zed" erasure={{ kind: "refused", reason: "tombstone" }} timeZone="Europe/Zurich" />, []],
  ["the duplicates", <MemberDuplicatesManager key="s" initialPairs={[pair] as never} isOwner prefilterMemberId="a" prefilterMemberName="Alix Roy" />, []],
  ["no duplicate for a member", <MemberDuplicatesManager key="s" initialPairs={[pair] as never} isOwner={false} prefilterMemberId="z" prefilterMemberName="Zed" />, []],
  ["the certificate", <CertificateView key="s" memberId="v1" memberName="Alix Roy" organizationName="Zed" entries={[hours("r1"), hours("r2", { attested: false }), hours("r3", { attested: false, endedEarly: true })] as never} defaultPeriod={year} generatedAt="mot" />, []],
  ["the availability asked", <AvailabilityManager key="s" eventId="e1" enabled open deadlineSentence="mot" overview={overview as never} members={[{ ...person, id: "m" }]} allTags={["Tri"]} />, [/Relancer/]],
  ["the availability to ask", <AvailabilityManager key="s" eventId="e1" enabled={false} open={false} deadlineSentence="mot" overview={{ ...overview, rows: [] } as never} members={[{ ...person, id: "m" }]} allTags={["Tri"]} />, []],
  ["the request for availability", <AvailabilityManager key="s" eventId="e1" enabled open deadlineSentence="mot" overview={{ ...overview, rows: [] } as never} members={[{ ...person, id: "m" }]} allTags={["Tri"]} />, [/Demander/]],
  ["a proposal", <AssistantProposalReview key="s" {...review({})} />, [/Rejeter/]],
  ["a proposal that no longer applies", <AssistantProposalReview key="s" {...review({ blocked: ["mot"] })} />, []],
  ["a new event proposed", <AssistantProposalReview key="s" {...review({ eventId: null, review: newEvent })} />, [/Rejeter/]],
]

/** Dates, and sentences put together by the shared modules (event-availability-text.ts, member-import-plan.ts, members-list.ts…). */
const prepared = [
  "1 personne sans réponse. Une personne contactée il y a moins de 48 h n'est pas relancée.",
  "1 à créer, 1 à mettre à jour, 1 déjà présent ignoré, 1 ligne en erreur.",
  "2 dates sur 2",
  "2 mai 2031",
  "Lien envoyé le dimanche 1er juin à 10h",
]

const left = () => outside([...prepared, ...names])

it.each(screens)("%s: no text outside the catalogue, panel by panel", (_name, ui, buttons) => {
  show(ui)
  const seen = [left()]
  for (const button of buttons) { press(button); seen.push(left()) }
  expect(seen).toEqual(seen.map(() => []))
})

it("a merge has no text outside the catalogue, from the preview to the result", async () => {
  const keep = { id: "k", firstName: "Alix", lastName: "Roy", email: "a@x.ch" }
  const absorb = { id: "z", firstName: "Max", lastName: "Lo", email: "b@x.ch", active: true }
  const conflicts = [
    { kind: "same_shift", shiftId: "s1", shiftLabel: "mot", blocking: false, resolvedBy: "rank" },
    { kind: "overlap", shiftIds: ["s1", "s2"], labels: ["mot", "Zed"] },
    { kind: "role_limit", roleName: "Bar", limit: 1, count: 2 },
    { kind: "min_age", shiftId: "s3", shiftLabel: "mot", minAge: 16, birthDate: null },
    { kind: "reserved_role", shiftId: "s4", shiftLabel: "mot", reservedTags: [], memberTags: [] },
    { kind: "reserved_answer", shiftId: "s5", shiftLabel: "mot" },
    { kind: "same_question", questionId: "q1", eventId: "e1", blocking: false },
    { kind: "same_event_invite", eventId: "e1", blocking: false, resolvedBy: "choice" },
  ]
  const preview = {
    fieldDiffs: [{ field: "email", keepValue: "a@x.ch", absorbValue: null, differs: true }], conflicts, blocking: [],
    counts: { registrationsByStatus: { active: 1, waiting: 2 }, invites: 1, answers: 1, pushSubscriptionsDropped: 1, deliveryOutcomesReassigned: 1, deliveryOutcomesLeft: 1, sectorLeadersToReview: 1 },
  }
  vi.stubGlobal("fetch", vi.fn(async (url: string) => json(url.endsWith("/merge-preview") ? { keep, absorb, preview } : url.endsWith("/merge") ? { counts: { registrationsMoved: 2, invitesMoved: 1 }, resend: { sent: 1, failed: 0 } } : [absorb])))
  show(<MemberMergeFlow member={keep} />)
  const seen = [left()]
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Lo" } })
  press(/Chercher/)
  fireEvent.click(await screen.findByRole("button", { name: /Fusionner avec cette fiche/ }))
  await screen.findByRole("button", { name: /Fusionner les deux fiches/ })
  seen.push(left())
  press(/Fusionner les deux fiches/)
  seen.push(left())
  press(/Confirmer la fusion/)
  await screen.findByRole("heading", { name: /Fusion effectuée/ })
  seen.push(left())
  expect(seen).toEqual([[], [], [], []])
})

it("an import has no text outside the catalogue, from the file to the result", async () => {
  const line = (n: number, action: string) => ({ line: n, action, firstName: "Alix", lastName: "Roy", email: null, phone: null, tags: [] })
  const analysis = {
    plan: { lines: [line(2, "create"), line(3, "update"), line(4, "skip")], errors: [{ line: 5, reason: "mot" }], counts: { create: 1, update: 1, skip: 1, error: 1 }, newTags: ["Tri"], reusedTags: ["Zed"] },
    fileHash: "f", planHash: "p", detectedColumns: { firstName: "mot", phone: null }, totalParsed: 4,
  }
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json(analysis)).mockResolvedValueOnce(json({ created: 1, updated: 1, skipped: 1, totalParsed: 4, errors: [{ line: 5, reason: "mot" }] })))
  const { container } = show(<ImportModal onClose={vi.fn()} onImported={vi.fn()} />)
  const seen = [left()]
  fireEvent.change(container.ownerDocument.querySelector('input[type="file"]')!, { target: { files: [new File(["prenom"], "mot", { type: "text/csv" })] } })
  press(/Analyser le fichier/)
  await screen.findByRole("button", { name: /Importer 2/ })
  seen.push(left())
  press(/Importer 2/)
  await screen.findByText(/Import terminé/)
  seen.push(left())
  expect(seen).toEqual([[], [], []])
})

/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { ReactNode } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import DocTopicLink from "@/components/admin/DocTopicLink"
import DraftBoard from "@/components/admin/DraftBoard"
import { EventPreviewBanner, EventPreviewResult } from "@/components/admin/EventPreviewParts"
import ProposalWorkspace from "@/components/admin/ProposalWorkspace"
import ShiftAssistPanel from "@/components/admin/ShiftAssistPanel"
import type { CandidateRow } from "@/lib/availability-assist"
import type { DraftBoardData } from "@/lib/draft-board-data"
import type { ProposalPageData } from "@/lib/proposal-page-data"
import { textsIn } from "../testing"
import { outside, PSEUDO } from "./organiser-texts"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

// Draft assignments, generated proposals, assigning by availability, the volunteer preview and the
// confirmations (#1981), in the pseudo-language: a text without brackets is not in the catalogue.
const names = ["Alix Roy", "Max Lo", "Alix", "a@x.ch", "Zed", "Bar", "mot"]
const show = (ui: ReactNode) => render(ui, { wrapper: textsIn(PSEUDO) })
const press = (name: RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0])
const answer = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })))

Element.prototype.scrollIntoView = vi.fn()
beforeEach(() => answer({}, 500))
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const D1 = "2031-07-10"
const D2 = "2031-07-11"

// --- « Affectations en brouillon » ---
const draft = { id: "d1", revision: 2, source: "proposal", locked: true, stale: true, staleText: "mot", ackKey: "a|k", acked: false, problems: ["mot"], markers: ["mot"] }
const item = (over: object = {}) => ({ kind: "draft", shiftId: "s1", name: "Bar", startTime: "10:00", time: "10:00", fit: "outside", fitLabel: "mot", fitDetail: "", review: null, draft, ...over })
const items = [
  item(), item({ shiftId: "s2", draft: { ...draft, id: "d2", source: "manual", locked: false, stale: false } }),
  item({ kind: "confirmed", shiftId: "s3", registrationId: "r1", review: "mot", draft: undefined }), item({ kind: "pending", shiftId: "s4", registrationId: "r2", draft: undefined }),
]
const COVERAGE = [{ date: D1, missing: 0, shifts: [] }, { date: D2, missing: 2, shifts: [{ shiftId: "s1", name: "Bar", time: "10:00", missing: 2 }] }]
const problem = { code: "ack_missing", draftId: "d1", volunteerId: "v1", shiftId: "s1", message: "mot", short: "mot", anchor: "x", date: D2 }
const SUMMARY = { drafts: 3, people: 2, stale: 1, ackMissing: 1, withoutEmail: 1, toReview: [{ volunteerId: "v1", date: D2, name: "Bar", time: "10:00" }], coverage: COVERAGE, problems: [problem, { ...problem, draftId: "d2" }], selection: [{ id: "d1", revision: 2 }] }
const board = (summary: object = {}, rows = true) => ({
  dates: [D1, D2], collecting: true, protection: "off", scope: "event", summary: { ...SUMMARY, ...summary },
  rows: rows ? [{ volunteerId: "v1", firstName: "Alix", lastName: "Roy", sameNameHint: "a@x.ch", hasEmail: true, reviewTexts: ["mot"], seenRevision: 1, committedMinutes: 240, draftMinutes: 240, findings: [], markers: ["mot"], problemCount: 1,
    cells: [{ date: D1, availability: "mot", availabilityKind: "unavailable", items: [] }, { date: D2, availability: "mot", availabilityKind: "ranges", items }] }] : [],
}) as unknown as DraftBoardData
const drafts = (data: DraftBoardData, over: object = {}) => <DraftBoard key="s" eventId="e1" board={data} day={D2} view="grid" scope="event" basePath="/x" proposals {...over} />

// --- « Proposition d'affectations » ---
const run = {
  id: "r1", ordinal: 1, sameAs: null, createdAt: new Date("2031-06-01T10:00:00Z"), startedAt: null, finishedAt: null, writtenAt: null, writtenCount: 0, droppedCount: 0, progress: null,
  configuration: null, written: null, stale: [], cancelRequested: false, stopReason: null, outcome: null, report: null, status: "running",
}
const person = { volunteerId: "v1", targetMinutes: 720, plannedMinutes: 360, generatedMinutes: 360, generated: 1, gapMinutes: -360, categories: [{ category: "poste:Bar", days: 1 }], nightAddOns: 2 }
const report = {
  version: 1, outcome: "complete", execution: "finished", stopReason: "budget", certificates: [],
  assignments: [{ shiftId: "s1", volunteerId: "v1", seat: "critical", plannedMinutes: 360, targetMinutes: 720, otherCategoryThanDayBefore: false, preferred: false, avoided: false }],
  gaps: [], people: [person, { ...person, volunteerId: "v9", categories: [], nightAddOns: 0 }],
  coverage: { seats: 3, filled: 3, criticalSeats: 3, criticalFilled: 3, reserveSeats: 0, reserveFilled: 0 },
}
const shift = (id: string, date: string, sector: string | null) => ({ id, roleName: id === "s1" ? "Bar" : "Zed", label: "mot", date, startTime: "09:00", endTime: "15:00", capacity: 2, held: 0, sector, open: true })
const proposal = (over: object = {}) => ({
  eventId: "e1", timeZone: "Europe/Zurich", dates: [D1, D2], shifts: [shift("s1", D1, null), shift("s2", D2, "mot")],
  postes: [{ roleName: "Bar", sector: null, capacity: 2 }, { roleName: "Zed", sector: "mot", capacity: 1 }],
  people: [{ volunteerId: "v1", firstName: "Alix", lastName: "Roy", answered: true, targetMinutes: null, targetRevision: null, suggestionMinutes: 720 }, { volunteerId: "v2", firstName: "Max", lastName: "Lo", answered: false, targetMinutes: 360, targetRevision: 2, suggestionMinutes: 0 }],
  protection: "on", maxEventMinutes: 2880, lastConfiguration: null, runs: [], proposedByShift: { s1: 2 }, run: null, names: { v1: "Alix Roy", v2: "Max Lo" }, shiftWords: { s1: "mot" }, ...over,
}) as unknown as ProposalPageData
const work = (over: object = {}) => <ProposalWorkspace key="s" data={proposal(over)} eventInfoHref="/i" draftsHref="/d" basePath="/p" />
const partial = { ...run, status: "interrupted", outcome: "partial", stopReason: "cancelled", report }

// --- « Affecter selon les disponibilités » ---
const candidate = (id: string, state: string, over: object = {}) => ({
  volunteerId: id, firstName: "Alix", lastName: "Roy", sameNameHint: null, fit: { state, totalMinutes: 60, coveredMinutes: 0, outsideMinutes: 60, unknownMinutes: 0, needsAck: true, ranges: [] }, ackKey: `${id}|k`, minutes: { confirmed: 60, pending: 0, draft: 0, committed: 60, sameDay: 60 }, shiftDay: "2031-07-11", serviceDay: false,
  backToBack: ["mot"], overlaps: ["mot"], eligible: true, workload: ["mot"], reviewNeeded: false, reviewReasons: ["merge"], draftOnShift: false, ...over,
}) as unknown as CandidateRow
const assist = (rows: CandidateRow[]) => <ShiftAssistPanel key="s" eventId="e1" shift={{ id: "s1", name: "Bar" }} rows={rows} />

const recap = { title: "mot", lead: "mot", warning: "mot", lines: ["mot"], confirmLabel: "mot", danger: true }
const nothing = () => {}

/** What each screen shows, and the buttons that open its panels. */
const screens: [string, ReactNode, RegExp[]][] = [
  ["the drafts", drafts(board()), [/Marquer comme vu/, /Par jour/, /Ajouter/]],
  ["the drafts, every member, one problem", drafts(board({ problems: [problem], toReview: [], withoutEmail: 0 }), { scope: "all" }), []],
  ["the drafts to publish", drafts(board({ problems: [] })), [/^.?Publier les affectations/, /^.?Publier\]?$/]],
  ["no draft and nobody", drafts(board({ drafts: 0, selection: [], problems: [] }, false)), []],
  ["a new proposal", work(), [/Tout décocher/, /Appliquer la suggestion/, /Remplir avec/, /Générer/]],
  ["a proposal that replaces drafts", work(), [/Appliquer la suggestion/, /Générer/]],
  ["a proposal without the protection", work({ protection: "off", people: [] }), []],
  ["a proposal with half a protection", work({ protection: "incomplete" }), [/Générer/]],
  ["a computation that runs", work({ run: { ...run, progress: { evaluations: 1200 }, cancelRequested: true } }), []],
  ["a computation that waits", work({ run: { ...run, status: "queued" } }), [/Arrêter/]],
  ["a failed computation", work({ run: { ...run, status: "failed" } }), []],
  ["a written result", work({ run: { ...run, status: "finished", outcome: "complete", stopReason: "budget", report, writtenAt: new Date(), writtenCount: 2, written: { replaced: ["d1", "d2"] } } }), []],
  ["a result nothing was written of", work({ run: { ...run, status: "finished", outcome: "complete", report, writtenAt: new Date() } }), []],
  ["a partial result", work({ run: partial }), [/résultat partiel/, /Écrire/]],
  ["a partial result of older data", work({ run: { ...partial, stale: ["shifts"] } }), [/résultat partiel/, /Écrire/]],
  ["the people for a shift", assist([candidate("v1", "full", { ackKey: null }), candidate("v2", "outside"), candidate("v3", "absent"), candidate("v4", "partial", { eligible: false }), candidate("v5", "unknown", { draftOnShift: true })]), [/Par nom/, /répartir/, /Ajouter en brouillon/, /Inscrire maintenant/]],
  ["the people for a shift, all away", assist([candidate("v2", "outside"), candidate("v3", "absent")]), [/Inscrire maintenant/]],
  ["nobody for a shift", assist([]), []],
  ["the preview of a draft event", <EventPreviewBanner key="s" published={false} adminEventUrl="/x" />, []],
  ["the preview of a published event", <EventPreviewBanner key="s" published adminEventUrl="/x" />, []],
  ["the preview's result", <EventPreviewResult key="s" result={{ confirmationMessage: null, subject: "mot", html: "", waitlistedShiftIds: ["s1", "s2"] }} headingRef={{ current: null }} onBack={nothing} />, []],
  ["a confirmation", <ConfirmActionModal key="s" recap={recap} busy={false} onConfirm={nothing} onCancel={nothing} challenge={{ label: "mot", expected: "Zed" }} lateWarning={{ text: "mot" }} />, [/^mot$/]],
  ["a confirmation that failed", <ConfirmActionModal key="s" recap={recap} busy={false} error="mot" onConfirm={nothing} onCancel={nothing} />, []],
  ["a confirmation whose other way failed", <ConfirmActionModal key="s" recap={recap} busy={false} error="mot" onConfirm={nothing} onCancel={nothing} secondaryAction={{ label: "mot", onClick: nothing, failed: true }} />, []],
  ["the documentation of a topic", <DocTopicLink key="s" href="/doc/x" about="mot" />, []],
]

/** Dates, and sentences put together by the shared modules. */
const prepared = [
  "Jeudi 10 juillet", "Vendredi 11 juillet", "vendredi 11 juillet", "jeu. 10 juil.", "ven. 11 juil.", "2 places à pourvoir", "3 places couvertes sur 3", "2 jours d'affilée au plus, 2 ajouts de nuit par personne au plus",
  "Proposition 1, lancée le 1er juin à 12:00.",
]
/** The same, with the hours or the name of a person in them (availability-assist.ts, proposal-explanations.ts, proposal-config.ts). */
const composed = /^(\d+\sh prévues pour un objectif|Disponible sur tout le créneau\. |Proposition périmée\s: |(Ajouter quand même|Garder ce brouillon)\s: je sais qu|Libre .* pas disponible|Pas disponible \d)/
const left = () => outside([...prepared, ...names]).filter((text) => !composed.test(text))
const settled = () => waitFor(() => expect(screen.queryByRole("button", { name: /…( ?: .*| )?\]$/ })).toBeNull())

it.each(screens)("%s: no text outside the catalogue, panel by panel", async (_name, ui, buttons) => {
  show(ui)
  const seen = [left()]
  for (const button of buttons) {
    press(button)
    seen.push(left())
    await settled()
    seen.push(left())
  }
  expect(seen).toEqual(seen.map(() => []))
})

it("a confirmation that runs", () => {
  show(<ConfirmActionModal recap={recap} busy onConfirm={nothing} onCancel={nothing} />)
  expect(left()).toEqual([])
})

it("a draft's dialog, its review, its lock and its removal have no text outside the catalogue", async () => {
  show(drafts(board()))
  const seen: string[][] = []
  for (const id of ["grid-draft-d1", "grid-draft-d2"]) {
    fireEvent.click(document.getElementById(id)!)
    seen.push(left())
    for (const name of [/Enregistrer la relecture/, /errouiller/, /Retirer ce brouillon/]) {
      press(name)
      seen.push(left())
      await settled()
    }
    press(/Annuler/)
    press(/Fermer/)
  }
  expect(seen).toEqual(seen.map(() => []))
})

it("the shifts to add a person to, with and without a declared absence", async () => {
  const option = (id: string, over: object = {}) => ({ shiftId: id, name: "Bar", time: "10:00", occupied: 1, capacity: 3, drafted: 1, fit: "outside", fitLabel: "mot", fitDetail: "mot", workload: ["mot"], ackKey: "k", taken: null, ...over })
  const options = [option("s1"), option("s2", { fitLabel: null, ackKey: null, occupied: 0, drafted: 0 }), option("s3", { taken: "registered" }), option("s4", { taken: "draft" })]
  for (const body of [{ options, absence: null }, { options, absence: "mot" }, { options: [], absence: null }]) {
    answer(body)
    const { unmount } = show(drafts(board()))
    fireEvent.click(document.getElementById(`grid-add-v1-${D2}`)!)
    await waitFor(() => expect(screen.getAllByRole("status").some((s) => /créneau/.test(s.textContent ?? ""))).toBe(true))
    const seen = [left()]
    if (body.options.length > 0 && !body.absence) {
      press(/^.?Ajouter en brouillon/)
      seen.push(left())
      fireEvent.click(screen.getAllByRole("button", { name: /^.?Ajouter en brouillon/ })[1])
      await waitFor(() => expect(document.getElementById("option-added-s2")).not.toBeNull())
      seen.push(left())
    }
    expect(seen).toEqual(seen.map(() => []))
    unmount()
  }
})

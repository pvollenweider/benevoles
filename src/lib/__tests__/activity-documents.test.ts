// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { attendanceCsv } from "../attendance"
import type { EventKind } from "../event-kind"
import { buildDayParts } from "../pdf-export-gantt"
import { renderBadges } from "../print-badges"
import { renderSheet, SHEET_VIEWS, type SheetData, type SheetShift } from "../print-sheets"
import { refusalBody } from "../question-answer"
import { answerSummary } from "../question-answer-summary"
import { questionAnswerConditionProblem, questionChangeProblem } from "../question-rules"
import { buildWeeks, weeklyCsv } from "../weekly-grid"

/** What an organiser of an activity prints or downloads (#1981) speaks of activities and people. */

const VOLUNTEERING = /bénévol|mission|(?<!\p{L})postes?(?!\p{L})/iu
/** The text of a page, read aloud or not, without its styles; the names given to a part of it are read too. */
const said = (html: string) => {
  const page = new DOMParser().parseFromString(html, "text/html")
  page.querySelectorAll("style, script").forEach((e) => e.remove())
  const names = [...page.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label"))
  return [page.title, page.body.textContent, ...names].join(" ")
}

const people = [{ id: "v1", firstName: "Aline", lastName: "Dubois", email: "a@x.ch", phone: "079 111 11 11" }, { id: "v2", firstName: "Bob", lastName: "Roy", email: null, phone: null }]
const shift = (over: Partial<SheetShift> & { id: string }): SheetShift => ({ roleName: "Yoga doux", label: "Débutants", date: "2031-07-04", startTime: "10:00", endTime: "11:00", capacity: 3, minVolunteers: 3, registrations: people, ...over })
const shifts = [shift({ id: "s1" }), shift({ id: "s2", roleName: "Poterie", label: "Poterie", startTime: "14:00", endTime: "16:00", contactName: "Léa", registrations: [people[0]] }), shift({ id: "s3", roleName: "Chant", label: "Chant", date: "2031-07-05", registrations: [] })]
const answers = (registered: boolean) => answerSummary(
  [{ id: "q1", label: "Taille", type: "single", options: ["S", "M"], required: false, position: 0, archivedAt: null, parentId: null, showIfValues: [], displayScope: "roles", displayRoleNames: ["Poterie"], roleName: null, answers: [{ volunteerId: "v1", values: ["M"] }] }] as never,
  (registered ? [{ volunteerId: "v1", status: "active", shift: { roleName: "Poterie" } }, { volunteerId: "v2", status: "waiting", shift: { roleName: "Poterie" } }] : []) as never,
)
const sheet = (kind: EventKind, over: Partial<SheetData> = {}): SheetData => ({ kind, eventTitle: "Saison", organizationName: "Club", printedAt: "04.07.2031 08:00", shifts, leaders: [{ roleName: "Poterie", name: "Sam" }], answers: answers(true), ...over })

describe("the documents of an activity", () => {
  it.each(SHEET_VIEWS.map((v) => v.id))("sheet « %s », filled, empty and without answers", (view) => {
    for (const over of [{}, { shifts: [] }, { shifts: [shifts[2]] }, { answers: answers(false) }]) expect(said(renderSheet(view, sheet("activite", over)))).not.toMatch(VOLUNTEERING)
  })
  it("the day cut in bands, for a dense day", () => {
    const dense = Array.from({ length: 30 }, (_, i) => shift({ id: `d${i}`, roleName: `Atelier ${i}`, startTime: `${String(6 + (i % 16)).padStart(2, "0")}:00`, endTime: `${String(7 + (i % 16)).padStart(2, "0")}:00` }))
    for (const view of ["day", "role"] as const) expect(said(renderSheet(view, sheet("activite", { shifts: dense })))).not.toMatch(VOLUNTEERING)
  })
  it("badges, and the sentence of an empty choice", () => {
    const badges = { kind: "activite" as const, eventTitle: "Saison", organizationName: "Club", shifts }
    const chosen = { role: "Poterie", volunteer: null, lastName: true, shifts: true, color: "role" as const }
    for (const data of [badges, { ...badges, shifts: [] }]) for (const options of [undefined, chosen, { ...chosen, volunteer: "gone" }]) expect(said(renderBadges(data, options))).not.toMatch(VOLUNTEERING)
  })
  it("the full export's timeline and summary", () => {
    const rows = shifts.slice(0, 2).map((s) => ({ ...s, date: new Date(s.date), registrations: [], waitlistEntries: [] }))
    const { gantt, recap } = buildDayParts(new Date("2031-07-04"), rows as never, [], true, { sectors: [], sectorOf: {} }, "activite")
    expect(said(gantt + recap)).not.toMatch(VOLUNTEERING)
  })
  it("the spreadsheets", () => {
    const row = { firstName: "Aline", lastName: "Dubois", email: "a@x.ch", phone: null, roleName: "Poterie", label: "Poterie", date: "2031-07-04", startTime: "14:00", endTime: "16:00", checkedInAt: null, outsideVolunteering: false }
    expect(weeklyCsv(buildWeeks(shifts.map((s) => ({ ...s, registrations: [] }))), "activite")).toContain("Activité;")
    expect(attendanceCsv([row], "Europe/Zurich", "activite").split("\r\n")[0]).toContain(";Activité;")
    expect(attendanceCsv([row], "Europe/Zurich", "benevolat").split("\r\n")[0]).toContain(";Poste;")
  })
  it("the refusals about a question", () => {
    const question = { id: "q1", label: "Permis", type: "single", options: ["Oui"], parentId: null, displayScope: "event", archivedAt: null } as never as Parameters<typeof questionAnswerConditionProblem>[0]
    expect(questionAnswerConditionProblem({ ...question, type: "text" }, [{ roleName: "Poterie", reservedAnswers: ["Oui"] }], "activite")).toBe("L'activité «\u00a0Poterie\u00a0» dépend de cette question\u00a0: elle doit rester une question à choix.".replaceAll("\u00a0", " "))
    expect(questionChangeProblem({ type: "single", options: ["S", "M"] }, { type: "single", options: ["M"] }, ["S"], 1, "activite")).toMatch(/^Des personnes ont choisi/)
    expect(refusalBody("scopeEmpty", "activite").error).toBe("Cochez au moins une activité, ou posez la question à toutes les personnes.")
  })
})

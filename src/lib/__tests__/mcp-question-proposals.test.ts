// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Sign-up questions proposed by an MCP assistant (#1742, lot 5c): the rules of the question editor
 * (5 at most, choices, follow-ups one level deep, postes of the event), for an existing event and a
 * new one. Existing questions are never edited.
 */

const m = vi.hoisted(() => ({ defaults: vi.fn() }))
vi.mock("@/lib/event-create", () => ({ newEventDefaults: m.defaults }))

import { frenchAnswers } from "@/i18n/answers"
import { checkProposal, questionBaseline, sameBaseline } from "@/lib/mcp-change-proposals"
import { proposalReview, proposalSummary } from "@/lib/mcp-change-review"

const NOW = new Date("2027-06-01T10:00:00Z")
const day = (s: string) => new Date(`${s}T00:00:00.000Z`)

type Question = { id: string; label: string; type: string; options: string[]; parentId: string | null }

function fakeDb(questions: Question[] = [], roles: string[] = ["Bar"]) {
  const event = { id: "ev-1", organizationId: "org-a", startDate: day("2027-06-10"), endDate: day("2027-06-12"), personalDataAnonymizedAt: null, sectorsAdoptedAt: null, sectorsEnabled: false, organization: { timeZone: "Europe/Zurich" } }
  return {
    event: { findFirst: async ({ where }: { where: { id: string; organizationId: string } }) => (where.id === event.id && where.organizationId === event.organizationId ? event : null) },
    sector: { findMany: async () => [] },
    shift: { findMany: async () => roles.map((roleName) => ({ roleName, sectorId: null, status: "open", updatedAt: day("2027-05-01") })) },
    registration: { groupBy: async () => [] },
    eventQuestion: { findMany: async ({ where }: { where: { eventId: string } }) => (where.eventId === "ev-1" ? questions : []) },
    organization: { findUnique: async () => ({ timeZone: "Europe/Zurich" }) },
  }
}

const YESNO = { op: "create_question", ref: "benevole", label: "Avez-vous déjà été bénévole ?", type: "yesno" }

beforeEach(() => {
  m.defaults.mockReset()
  m.defaults.mockResolvedValue({ org: null, sectorsEnabled: false })
})

describe("create_question on an existing event", () => {
  it("accepts a question, a choice question and a follow-up of a question created just before, and records the questions it starts from", async () => {
    const r = await checkProposal(fakeDb([{ id: "q-1", label: "Taille", type: "single", options: ["S", "M"], parentId: null }]), "org-a", "ev-1", [
      YESNO,
      { op: "create_question", label: "Où ?", type: "text", parentRef: "benevole", showIfValues: ["Oui"] },
      { op: "create_question", label: "Régime", type: "multiple", options: ["Végétarien", "végétarien", "Sans gluten"], displayScope: "roles", displayRoleNames: ["Bar"] },
    ], NOW)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.preview.questionsCreated).toBe(3)
    expect(r.baseline.questions).toEqual([questionBaseline({ id: "q-1", label: "Taille", type: "single", options: ["S", "M"], parentId: null })])
    expect(r.baseline.questions?.[0]).toMatch(/^q-1:[\w-]{16}$/)
  })

  it("records what a follow-up depends on: a question reworded, given other choices, another type or parent no longer has the same baseline", () => {
    const q = { id: "q-1", label: "Avez-vous une voiture ?", type: "single", options: ["Oui", "Non"], parentId: null }
    const base = questionBaseline(q)
    expect(questionBaseline({ ...q })).toBe(base)
    expect(questionBaseline({ ...q, label: "Avez-vous un vélo ?" })).not.toBe(base)
    expect(questionBaseline({ ...q, options: ["Oui", "Non", "Peut-être"] })).not.toBe(base)
    expect(questionBaseline({ ...q, options: ["Non", "Oui"] })).not.toBe(base)
    expect(questionBaseline({ ...q, type: "multiple" })).not.toBe(base)
    expect(questionBaseline({ ...q, parentId: "q-0" })).not.toBe(base)
    expect(sameBaseline({ questions: [base] }, { questions: [questionBaseline({ ...q, label: "Avez-vous un vélo ?" })] })).toBe(false)
  })

  it("refuses a sixth question, counting those the event has", async () => {
    const existing = ["a", "b", "c", "d"].map((id) => ({ id, label: id, type: "text", options: [], parentId: null }))
    const r = await checkProposal(fakeDb(existing), "org-a", "ev-1", [YESNO, { op: "create_question", label: "Encore", type: "text" }], NOW)
    expect(r).toEqual({ ok: false, problems: [{ index: 1, message: "5 questions au plus par événement (il en a déjà 4)." }] })
  })

  it("applies the editor's rules: two choices at least, follow-up of a yes/no or choice question, one level, postes of the event", async () => {
    const db = fakeDb([{ id: "q-text", label: "Remarque", type: "text", options: [], parentId: null }])
    const problem = async (ops: unknown[]) => {
      const r = await checkProposal(db, "org-a", "ev-1", ops, NOW)
      return r.ok ? null : r.problems[0].message
    }
    expect(await problem([{ op: "create_question", label: "Choix", type: "single", options: ["Seul"] }])).toBe("Donnez au moins deux choix.")
    expect(await problem([{ op: "create_question", label: "Suite", type: "text", parentId: "q-text", showIfValues: ["x"] }])).toContain("Oui / non ou à choix")
    expect(await problem([YESNO, { op: "create_question", ref: "suite", label: "Suite", type: "yesno", parentRef: "benevole", showIfValues: ["Oui"] }, { op: "create_question", label: "Suite de suite", type: "text", parentRef: "suite", showIfValues: ["Oui"] }])).toContain("ne peut pas avoir elle-même de question de suivi")
    expect(await problem([{ op: "create_question", label: "Suite", type: "text", parentRef: "absent", showIfValues: ["Oui"] }])).toContain("doit être créée par une opération create_question placée avant")
    expect(await problem([{ op: "create_question", label: "Cuisine ?", type: "text", roleName: "Cuisine" }])).not.toBeNull()
    expect(await problem([{ op: "create_question", label: "Bar ?", type: "text", displayScope: "roles", displayRoleNames: ["Cuisine"] }])).not.toBeNull()
    // A poste the proposal itself creates is known.
    expect(await problem([
      { op: "create_shift", roleName: "Cuisine", label: "Midi", date: "2027-06-11", startTime: "11:00", endTime: "14:00", capacity: 3 },
      { op: "create_question", label: "Cuisine ?", type: "text", roleName: "Cuisine" },
    ])).toBeNull()
  })

  it("never reaches another event's questions: a parent of another event is unknown", async () => {
    const r = await checkProposal(fakeDb(), "org-a", "ev-1", [{ op: "create_question", label: "Suite", type: "text", parentId: "q-other-event", showIfValues: ["Oui"] }], NOW)
    expect(r).toEqual({ ok: false, problems: [{ index: 0, message: expect.stringContaining("n'existe pas dans cet événement") }] })
  })
})

describe("create_question on a new event", () => {
  it("accepts questions after create_event, the postes of its new shifts allowed", async () => {
    const r = await checkProposal(fakeDb(), "org-a", null, [
      { op: "create_event", title: "Kermesse", startDate: "2027-07-03", endDate: "2027-07-03" },
      { op: "create_shift", roleName: "Bar", label: "Soir", date: "2027-07-03", startTime: "18:00", endTime: "23:00", capacity: 4 },
      { ...YESNO, roleName: "Bar" },
    ], NOW)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.preview.questionsCreated).toBe(1)
    expect(r.baseline.questions).toEqual([])
  })
})

describe("review of the questions", () => {
  it("shows each question with its type, choices, condition and poste, and counts them in the summary", () => {
    const review = proposalReview(frenchAnswers("assistantReview"), [
      { op: "create_question", ref: "benevole", label: "Déjà bénévole ?", type: "yesno", required: true },
      { op: "create_question", label: "Où ?", type: "text", parentRef: "benevole", showIfValues: ["Oui"] },
      { op: "create_question", label: "Taille", type: "single", options: ["S", "M"], parentId: "q-1", showIfValues: ["S"] },
      { op: "create_question", label: "Combien ?", type: "number", maxValue: 4, roleName: "Bar" },
    ], [], [], {}, [{ id: "q-1", label: "Votre taille" }])
    expect(review.questions).toEqual([
      { label: "Déjà bénévole ?", details: ["Oui / non", "obligatoire"] },
      { label: "Où ?", details: ["Texte court", "facultative", "seulement si « Oui » à « Déjà bénévole ? »"] },
      { label: "Taille", details: ["Choix unique", "facultative", "choix : S, M", "seulement si « S » à « Votre taille »"] },
      { label: "Combien ?", details: ["Nombre", "facultative", "nombre de 0 à 4", "poste : Bar"] },
    ])
    expect(proposalSummary(frenchAnswers("assistantReview"), { sectorsCreated: 0, sectorsRenamed: 0, shiftsCreated: 1, shiftsEdited: 0, questionsCreated: 2, rescheduledWithPeople: [] })).toBe("1 créneau ajouté, 2 questions d'inscription ajoutées.")
  })
})

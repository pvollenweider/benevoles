// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { appliedSentence } from "@/lib/mcp-applied-sentence"
import { proposalExpiry, proposalMoment, proposalReview, proposalSummary } from "@/lib/mcp-change-review"

/** The review of event changes an MCP assistant proposed (#1742, lot 5a), computed by the server. */

const shift = { id: "sh-1", roleName: "Buvette", label: "Service du soir", date: new Date("2026-12-19T00:00:00Z"), startTime: "17:00", endTime: "21:00", capacity: 4, minVolunteers: null, waitlistEnabled: false, requiresApproval: false, instructions: null, sectorName: null }

describe("proposalReview", () => {
  it("shows each change as before and after, in the application's words, and counts the people whose hours move", () => {
    const r = proposalReview([
      { op: "create_sector", ref: "bar", name: "Bar" },
      { op: "rename_sector", sectorId: "sec-1", name: "Restauration" },
      { op: "create_shift", roleName: "Bar", label: "Nuit", date: "2026-12-19", startTime: "22:00", endTime: "04:00", capacity: 2, minVolunteers: 2, waitlistEnabled: true, sectorRef: "bar" },
      { op: "update_shift", shiftId: "sh-1", set: { capacity: 5, endTime: "22:00", minVolunteers: 2, label: "Service du soir" } },
    ], [shift], [{ id: "sec-1", name: "Cuisine" }], { "sh-1": 3 })
    expect(r.sectors).toEqual([{ kind: "created", name: "Bar" }, { kind: "renamed", from: "Cuisine", to: "Restauration" }])
    expect(r.created).toEqual([{ roleName: "Bar", day: "samedi 19 décembre", hours: "22:00–04:00 (jusqu'au lendemain)", label: "Nuit", capacity: 2, minimum: "2", sector: "Bar", options: ["liste d'attente"] }])
    // An unchanged label is not listed.
    expect(r.edited).toEqual([{
      shiftId: "sh-1", heading: "Buvette · Service du soir, samedi 19 décembre, 17:00–21:00", people: 3, reschedules: true,
      changes: [{ field: "Horaire", from: "samedi 19 décembre, 17:00–21:00", to: "samedi 19 décembre, 17:00–22:00" }, { field: "Places", from: "4", to: "5" }, { field: "Minimum", from: "aucun", to: "2" }],
    }])
    expect(r.rescheduledPeople).toBe(3)
  })

  it("does not count people when only places or the label change, and says « celui du poste » for a shift without sector", () => {
    const r = proposalReview([
      { op: "update_shift", shiftId: "sh-1", set: { capacity: 6 } },
      { op: "create_shift", roleName: "Buvette", label: "x", date: "2026-12-19", startTime: "10:00", endTime: "12:00", capacity: 2 },
    ], [shift], [], { "sh-1": 3 })
    expect(r.rescheduledPeople).toBe(0)
    expect(r.edited[0].reschedules).toBe(false)
    expect(r.created[0].sector).toBe("celui du poste")
  })
})

describe("sentences", () => {
  it("summarises a proposal and an applied one", () => {
    expect(proposalSummary({ sectorsCreated: 1, sectorsRenamed: 0, shiftsCreated: 3, shiftsEdited: 2, rescheduledWithPeople: [] })).toBe("3 créneaux ajoutés, 2 modifiés, 1 secteur créé.")
    expect(proposalSummary({ sectorsCreated: 0, sectorsRenamed: 0, shiftsCreated: 0, shiftsEdited: 1, rescheduledWithPeople: [] })).toBe("1 créneau modifié.")
    expect(appliedSentence({ created: 3, edited: 2, sectors: 0, notified: 3 })).toBe("Changements appliqués : 3 créneaux ajoutés, 2 créneaux modifiés. 3 emails partent vers les personnes dont l'horaire change.")
    expect(appliedSentence({ created: 0, edited: 1, sectors: 0, notified: 0 })).toBe("Changements appliqués : 1 créneau modifié.")
  })
})

describe("a new event (lot 5b)", () => {
  it("shows the event's fields as written, its days and the options set, then its shifts", () => {
    const review = proposalReview([
      { op: "create_event", title: " Fête du village ", startDate: "2027-07-03", endDate: "2027-07-04", location: "Place", description: "Deux jours **de fête**", registrationOpensAt: "2027-06-15T18:00", requirePhone: true, cancelDeadlineDays: 2, cancelDeadlineHours: null },
      { op: "create_sector", ref: "bar", name: "Bar" },
      { op: "create_shift", roleName: "Bar", label: "Soir", date: "2027-07-03", startTime: "18:00", endTime: "23:00", capacity: 4, sectorRef: "bar" },
    ], [], [], {})
    expect(review.event).toEqual({
      title: "Fête du village",
      days: "du samedi 3 juillet au dimanche 4 juillet",
      fields: [
        { field: "Lieu", value: "Place" },
        { field: "Description", value: "Deux jours **de fête**" },
        { field: "Ouverture des inscriptions", value: "mardi 15 juin à 18:00" },
        { field: "Téléphone obligatoire", value: "oui" },
        { field: "Annulation par le bénévole", value: "jusqu'à 2 jours avant le créneau" },
      ],
    })
    expect(review.created).toHaveLength(1)
    expect(review.created[0].sector).toBe("Bar")
    expect(proposalReview([{ op: "create_event", title: "Kermesse", startDate: "2027-07-03", endDate: "2027-07-03", cancelDeadlineDays: undefined, cancelDeadlineHours: undefined }], [], [], {}).event).toEqual({ title: "Kermesse", days: "samedi 3 juillet", fields: [] })
  })

  it("names the new event in the summary and says it is a draft once applied", () => {
    expect(proposalSummary({ eventCreated: { title: "Kermesse", startDate: "2027-07-03", endDate: "2027-07-03" }, sectorsCreated: 0, sectorsRenamed: 0, shiftsCreated: 2, shiftsEdited: 0, rescheduledWithPeople: [] })).toBe("Nouvel événement « Kermesse », 2 créneaux ajoutés.")
    expect(appliedSentence({ eventCreated: true, created: 2, edited: 0, sectors: 1, notified: 0 })).toBe("Événement créé en brouillon : 2 créneaux ajoutés, 1 secteur créé. Il n'est pas publié : relisez-le, puis publiez-le quand il est prêt.")
    expect(appliedSentence({ eventCreated: true, created: 0, edited: 0, sectors: 0, notified: 0 })).toBe("Événement créé en brouillon. Il n'est pas publié : relisez-le, puis publiez-le quand il est prêt.")
  })
})

describe("dates", () => {
  it("writes the month out, in the organisation's zone", () => {
    expect(proposalMoment(new Date("2026-12-16T14:44:00Z"), "Europe/Zurich")).toBe("16 décembre à 15:44")
    expect(proposalExpiry(new Date("2027-01-15T10:00:00Z"), "Europe/Zurich")).toBe("15 janvier")
  })
})

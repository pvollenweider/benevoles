// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import availability from "../../../messages/fr/personal/availability.json"
import availabilityAnswers from "../../../messages/fr/planning/availability-answers.json"
import { AvailabilityAckError, availabilityAckBody } from "@/lib/availability-assist-data"
import { refusedDaysSentence } from "@/lib/availability-answer"
import { frenchDrafts } from "@/lib/draft-answer"
import { applySubmission } from "@/lib/event-availability"
import { frenchProposals } from "@/lib/proposal-answer"
import { frenchWorkloadAnswers } from "@/lib/workload-answer"

// What the server answers about assignments, proposals, availability and workload (#1981).
const values = (text: string) => [...text.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort()

describe("the refusal of dates and hours, to the person and to the organisers", () => {
  it("has the same keys with the same values in both views, which one function reads", () => {
    const codes = Object.keys(availabilityAnswers.refused) as (keyof typeof availabilityAnswers.refused)[]
    expect(codes).toHaveLength(6)
    for (const code of codes) expect(values(availabilityAnswers.refused[code]), code).toEqual(values(availability.refused[code]))
    expect([availabilityAnswers.hours, availabilityAnswers.hoursNextDay]).toEqual([availability.hours, availability.hoursNextDay])
  })

  it("asks each reader in their own voice", () => {
    const applied = applySubmission([{ date: "2026-07-10", ranges: [{ start: "08:00", end: "14:00" }, { start: "13:00", end: "18:00" }] }], [], ["2026-07-10"], "Europe/Zurich")
    if (applied.ok) throw new Error("expected a refusal")
    expect(refusedDaysSentence(applied.refusal, "person")).toMatch(/ Raccourcis l'un des deux\.$/)
    expect(refusedDaysSentence(applied.refusal, "organiser")).toMatch(/ Raccourcissez l'un des deux\.$/)
  })
})

describe("the acknowledgement asked before placing someone unavailable", () => {
  const missing = (state: "absent" | "outside", count: number) => Array.from({ length: count }, (_, i) => ({
    shiftId: `s${i}`, key: `k${i}`, state,
    said: state === "absent" ? { id: "a", fromDay: "2026-07-10", untilDay: "2026-07-11" } : { state, ranges: [], totalMinutes: 60, coveredMinutes: 0, outsideMinutes: 60, unknownMinutes: 0, needsAck: true },
  })) as unknown as AvailabilityAckError["missing"]
  const said = (state: "absent" | "outside", count: number, via?: Parameters<typeof availabilityAckBody>[2]) => availabilityAckBody(new AvailabilityAckError(missing(state, count)), "Zoé O'Neil", via).error

  it("says why, what to tick and what was not done", () => {
    expect(said("absent", 1)).toBe("Zoé O'Neil a déclaré une absence le jour de ce créneau : cochez la confirmation pour l'ajouter quand même. Rien n'a été ajouté.")
    expect(said("outside", 2, "accept")).toBe("Zoé O'Neil a indiqué ne pas être disponible pendant 2 de ces créneaux : cochez la confirmation pour accepter sa demande quand même. La demande n'a pas été acceptée.")
    expect(said("outside", 1, "swap")).toMatch(/pendant une partie de ce créneau : .* pour valider l'échange quand même\. L'échange n'a pas été effectué\.$/)
    expect(said("absent", 3, "publish")).toMatch(/pendant 3 de ces créneaux : .* pour publier l'affectation quand même\. Rien n'a été publié\.$/)
  })
})

describe("counts and names in the other answers", () => {
  it("agrees with the number", () => {
    expect(frenchDrafts("refusal", { count: 1 })).toBe("Rien n'a été publié\u00a0: 1 point à régler.")
    expect(frenchDrafts("refusal", { count: 3 })).toBe("Rien n'a été publié\u00a0: 3 points à régler.")
    expect(frenchProposals("targets.missing", { count: 1 })).toMatch(/: 1 n'en a pas\.$/)
    expect(frenchProposals("targets.missing", { count: 2 })).toMatch(/: 2 n'en ont pas\.$/)
  })

  it("names the only person concerned, else says how many", () => {
    expect(frenchWorkloadAnswers("policy", { count: 1, name: "Ana <b>" })).toMatch(/par le programme de Ana <b>\. /)
    expect(frenchWorkloadAnswers("dates", { count: 4, name: "Ana" })).toMatch(/le programme de 4 personnes ne respecterait plus/)
    expect(frenchWorkloadAnswers("lead.add", { count: 1, name: "Léo" })).toMatch(/^Ajout impossible : avec ce créneau, le programme de Léo /)
    expect(frenchWorkloadAnswers("lead.add", { count: 2, name: "Léo" })).toMatch(/^Ajout impossible : avec ces créneaux, /)
  })
})

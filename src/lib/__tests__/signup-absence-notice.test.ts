// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { signupAbsenceHits, signupAbsenceNotice, signupAbsenceParagraphs } from "@/lib/volunteer-absence-copy"

const flat = (s: string | null) => s?.replace(/\u00a0/g, " ") ?? null
const away = { fromDay: "2031-03-03", untilDay: "2031-03-20" }

describe("signupAbsenceHits (#1923)", () => {
  it("keeps only the days inside an absence, grouped by absence and sorted", () => {
    const other = { fromDay: "2031-04-01", untilDay: "2031-04-01" }
    expect(signupAbsenceHits(["2031-04-01", "2031-03-17", "2031-03-02", "2031-03-03", "2031-03-17"], [other, away])).toEqual([
      { ...away, days: ["2031-03-03", "2031-03-17"] },
      { ...other, days: ["2031-04-01"] },
    ])
  })

  it("is empty when no day falls in an absence, or there is none", () => {
    expect(signupAbsenceHits(["2031-03-02", "2031-03-21"], [away])).toEqual([])
    expect(signupAbsenceHits(["2031-03-05"], [])).toEqual([])
  })
})

describe("signupAbsenceNotice (#1923)", () => {
  it("says which day falls in which absence, and what to do, for a place or a request", () => {
    const text = flat(signupAbsenceNotice("active", [{ ...away, days: ["2031-03-04"] }]))
    expect(text).toMatch(/^Le mardi 4 mars 2031 tombe pendant ton absence du lundi 3 mars 2031 au jeudi 20 mars 2031\. /)
    expect(text).toMatch(/Si tu ne peux pas venir, retire-toi ou préviens l'organisation\. Si tu reviens plus tôt, change les dates de ton absence dans la section « Tes absences » de ta page pour toutes tes inscriptions auprès de l'organisation\.$/)
    expect(signupAbsenceNotice("requested", [{ ...away, days: ["2031-03-04"] }])).toBe(signupAbsenceNotice("active", [{ ...away, days: ["2031-03-04"] }]))
  })

  it("names several days and several absences without mixing them up", () => {
    const text = flat(signupAbsenceNotice("active", [
      { ...away, days: ["2031-03-04", "2031-03-11", "2031-03-18"] },
      { fromDay: "2031-04-01", untilDay: "2031-04-01", days: ["2031-04-01"] },
    ]))
    expect(text).toMatch(/^Le mardi 4 mars 2031, le mardi 11 mars 2031 et le mardi 18 mars 2031 tombent pendant ton absence du lundi 3 mars 2031 au jeudi 20 mars 2031\. Le mardi 1 avril 2031 tombe pendant ton absence du mardi 1 avril 2031\. /)
  })

  it("tells a waiting list that no place comes during the absence", () => {
    expect(signupAbsenceNotice("waiting", [{ ...away, days: ["2031-03-04"] }])).toMatch(/^Le mardi 4 mars 2031 \(liste d'attente\) tombe .+ aucune place ne te sera proposée sur ce créneau\. Si tu reviens plus tôt/)
  })

  it("gives the page one paragraph per situation, then what to do if the person comes back earlier, once", () => {
    const parts = signupAbsenceParagraphs({ held: [{ ...away, days: ["2031-03-04"] }], waiting: [{ ...away, days: ["2031-03-05", "2031-03-06"] }] }).map(flat)
    expect(parts).toHaveLength(3)
    expect(parts[0]).toMatch(/^Le mardi 4 mars 2031 tombe .+ retire-toi ou préviens l'organisation\.$/)
    expect(parts[1]).toMatch(/^Le mercredi 5 mars 2031 et le jeudi 6 mars 2031 \(liste d'attente\) tombent .+ sur ces créneaux\.$/)
    expect(parts[2]).toMatch(/^Si tu reviens plus tôt/)
    expect(signupAbsenceParagraphs({ held: [], waiting: [] })).toEqual([])
  })

  it("names the association in an email", () => {
    const text = flat(signupAbsenceNotice("active", [{ ...away, days: ["2031-03-04"] }], "Les Amis du Parc")!)
    expect(text).toContain("retire-toi ou préviens Les Amis du Parc.")
    expect(text).toContain("ta page pour toutes tes inscriptions chez Les Amis du Parc.")
    expect(text).not.toContain("organisation")
  })

  it("says nothing when no day is concerned", () => {
    expect(signupAbsenceNotice("active", [])).toBeNull()
  })
})

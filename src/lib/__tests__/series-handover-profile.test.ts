// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import { asksNothing, handoverNeeds, readHandoverProfile } from "../series-handover-profile"
import { handoverFact } from "../member-activity"
import type { Question } from "../event-questions"
import frHandover from "../../../messages/fr/handover.json"

const refusal = (field: string, code: keyof typeof frHandover.profile, max = 100) => ({ field, code, max, message: frHandover.profile[code].replace("{max}", String(max)) })

// What the person taking over a series gives first (#1923, lot 5d-3).

const q = (id: string, extra: Partial<Question> = {}): Question => ({ id, label: id, type: "text", options: [], required: false, ...extra })
const base = { requirePhone: false, roles: [{ roleName: "Bar", minAge: null }], asked: [] as Question[], answered: new Set<string>(), conventionAsked: false }

describe("handoverNeeds", () => {
  it("asks a new address for its name, a known member for nothing", () => {
    expect(handoverNeeds({ ...base, record: null })).toMatchObject({ name: true, phone: false, birthDate: null, questions: [], convention: false })
    const known = handoverNeeds({ ...base, record: { phone: null, birthDate: null } })
    expect(known.name).toBe(false)
    expect(asksNothing(known)).toBe(true)
  })

  it("asks the phone only when the event requires one and the record has none", () => {
    expect(handoverNeeds({ ...base, requirePhone: true, record: { phone: " ", birthDate: null } }).phone).toBe(true)
    expect(handoverNeeds({ ...base, requirePhone: true, record: { phone: "079 555 12 34", birthDate: null } }).phone).toBe(false)
  })

  it("asks the birth date for postes with a minimum age, said per poste, unless the record has it", () => {
    const roles = [{ roleName: "Bar", minAge: 16 }, { roleName: "Bar", minAge: 18 }, { roleName: "Accueil", minAge: null }]
    expect(handoverNeeds({ ...base, roles, record: null }).birthDate).toEqual([{ roleName: "Bar", minAge: 18 }])
    expect(handoverNeeds({ ...base, roles, record: { phone: null, birthDate: new Date("1990-01-01") } }).birthDate).toBeNull()
  })

  it("asks only the questions not answered yet, in order, and the convention when the organisation asks one", () => {
    const needs = handoverNeeds({ ...base, asked: [q("a"), q("b"), q("c")], answered: new Set(["b"]), conventionAsked: true, record: { phone: null, birthDate: null } })
    expect(needs.questions.map((x) => x.id)).toEqual(["a", "c"])
    expect(needs.convention).toBe(true)
    expect(asksNothing(needs)).toBe(false)
  })
})

describe("readHandoverProfile", () => {
  const tshirt = q("tshirt", { type: "single", options: ["S", "M"], required: true })
  const diet = q("diet")
  const allNeeds = { name: true, phone: true, birthDate: [{ roleName: "Bar", minAge: 16 }], questions: [tshirt], convention: true }

  it("says every missing field, each with its message", () => {
    const out = readHandoverProfile(allNeeds, [tshirt, diet], new Map(), {})
    expect(out).toEqual({ ok: false, errors: [
      refusal("firstName", "firstName"),
      refusal("lastName", "lastName"),
      refusal("phone", "phone"),
      refusal("birthDate", "birthDate"),
      { questionId: "tshirt", question: "tshirt", problem: { code: "required" }, message: "« tshirt » est obligatoire." },
      refusal("convention", "convention"),
    ] })
  })

  it("keeps what was asked, trimmed, and only the answers to the questions shown", () => {
    const out = readHandoverProfile(allNeeds, [tshirt, diet], new Map([["diet", ["Végétarien"]]]), {
      firstName: " Léa ", lastName: "Morand", phone: "079 555 12 34", birthDate: "1990-04-02",
      answers: { tshirt: "M", diet: "Sans gluten", other: "x" }, conventionAccepted: true,
    })
    expect(out).toEqual({ ok: true, given: { firstName: "Léa", lastName: "Morand", phone: "079 555 12 34", birthDate: "1990-04-02", answers: new Map([["tshirt", ["M"]]]) } })
  })

  it("ignores what is not asked, and refuses a birth date that cannot be real", () => {
    const needs = { name: false, phone: false, birthDate: [{ roleName: "Bar", minAge: 16 }], questions: [], convention: false }
    expect(readHandoverProfile(needs, [], new Map(), { firstName: "X", birthDate: "2999-01-01" })).toEqual({ ok: false, errors: [refusal("birthDate", "birthDateInvalid")] })
    expect(readHandoverProfile(needs, [], new Map(), { firstName: "X", birthDate: "2001-02-03" })).toEqual({ ok: true, given: { firstName: null, lastName: null, phone: null, birthDate: "2001-02-03", answers: new Map() } })
  })

  it("never takes the convention for accepted without a true tick, and bounds the name", () => {
    const needs = { name: true, phone: false, birthDate: null, questions: [], convention: true }
    const out = readHandoverProfile(needs, [], new Map(), { firstName: "x".repeat(101), lastName: "Morand", conventionAccepted: "true" })
    expect(out).toEqual({ ok: false, errors: [refusal("firstName", "nameTooLong"), refusal("convention", "convention")] })
  })
})

describe("handoverFact", () => {
  it("says a series given or received, with its dates, and nothing for other actions", () => {
    expect(handoverFact(textsOf("memberFacts"), { action: "member.series_handover_given", changes: { dates: { from: null, to: 3 } } })).toBe("A passé son inscription à toutes les dates d'un créneau à une autre personne (3 dates)")
    expect(handoverFact(textsOf("memberFacts"), { action: "member.series_handover_received", changes: { dates: { from: null, to: 1 } } })).toBe("A repris l'inscription à toutes les dates d'un créneau (1 date)")
    expect(handoverFact(textsOf("memberFacts"), { action: "member.series_handover_received" })).toBe("A repris l'inscription à toutes les dates d'un créneau")
    expect(handoverFact(textsOf("memberFacts"), { action: "member.updated" })).toBeNull()
  })
})

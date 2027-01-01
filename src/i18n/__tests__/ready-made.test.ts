// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import { EVENT_TEMPLATES, templateRhythm } from "@/lib/event-templates"
import { LIBRARY_TEMPLATES } from "@/lib/message-template-library"
import { KNOWN_ROLES } from "@/lib/roles"
import { buildVolunteerCharter, DEFAULT_VOLUNTEER_CHARTER, isCustomizedCharter } from "@/lib/volunteer-charter"
import { posteCategory } from "@/lib/poste-categories"
import convention from "../ready-made/fr/convention.json"
import eventTemplates from "../ready-made/fr/event-templates.json"
import library from "../ready-made/fr/message-library.json"
import postes from "../ready-made/fr/postes.json"
import { textsOf } from "../testing"

const sha = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16)

// Content proposed to the organiser, then theirs (#1981): one file per language, outside the
// catalogue, whose braces would be read as its own.
describe("the ready-made content", () => {
  it("is used in full: no entry of a file is left aside", () => {
    expect(LIBRARY_TEMPLATES.map((t) => t.id).toSorted()).toEqual(Object.keys(library.templates).toSorted())
    expect(EVENT_TEMPLATES.map((t) => t.id).toSorted()).toEqual(Object.keys(eventTemplates.templates).toSorted())
    const names = new Set(EVENT_TEMPLATES.flatMap((t) => [...t.shifts, ...(t.recurrences ?? [])]).flatMap((s) => [s.roleName, s.label]))
    expect(Object.values(eventTemplates.roles).filter((name) => !names.has(name))).toEqual([])
  })

  it("keeps the default convention word for word: its fingerprint is what volunteers accepted", () => {
    expect([sha(DEFAULT_VOLUNTEER_CHARTER), sha(buildVolunteerCharter({ hasOrgInsurance: false }))]).toEqual(["13d89535540343ea", "e23e8d9efccf5f1c"])
    expect(convention.body.filter((line) => line.includes("{insurance}"))).toEqual(["{insurance}"])
    expect(isCustomizedCharter(DEFAULT_VOLUNTEER_CHARTER)).toBe(false)
  })

  it("gives every example of a poste a family, by words without accents", () => {
    for (const name of KNOWN_ROLES) expect(posteCategory(name), name).not.toBeNull()
    for (const { keywords, weakKeywords } of Object.values(postes.families)) for (const word of [...keywords, ...weakKeywords]) expect(word).toMatch(/^[a-z0-9 ]+$/)
  })

  it("says the rhythm of a regular activity, one person or several", () => {
    const rhythm = (id: string) => templateRhythm(textsOf("newEvent"), EVENT_TEMPLATES.find((t) => t.id === id)!)
    expect(rhythm("distribution")[1]).toBe("Chauffeur : chaque samedi, de 08:00 à 09:00, 1 personne")
    expect(rhythm("epicerie")[0]).toBe("Caisse et accueil : chaque mardi et jeudi, de 17:00 à 19:30, 2 personnes")
  })
})

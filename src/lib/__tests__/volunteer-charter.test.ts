// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { hashCharterText } from "@/lib/charter-hash"
import {
  buildVolunteerCharter,
  charterStatusLabel,
  charterTextAfterToggle,
  DEFAULT_VOLUNTEER_CHARTER,
  FORMAL_INSURANCE_CLAUSE_WITH_ORG_RC,
  FORMAL_INSURANCE_CLAUSE_WITHOUT_ORG_RC,
  INSURANCE_CLAUSE_WITH_ORG_RC,
  INSURANCE_CLAUSE_WITHOUT_ORG_RC,
  isCustomizedCharter,
  isVolunteerConventionAsked,
  LEGACY_DEFAULT_CHARTERS,
  LEGACY_INSURANCE_CLAUSE_WITH_ORG_RC,
  LEGACY_INSURANCE_CLAUSE_WITHOUT_ORG_RC,
  matchDefaultCharter,
  planInsuranceParagraphUpdate,
  resolveCharterText,
} from "@/lib/volunteer-charter"

const WITH = buildVolunteerCharter({ hasOrgInsurance: true })
const WITHOUT = buildVolunteerCharter({ hasOrgInsurance: false })
const [OLDEST, FORMAL] = LEGACY_DEFAULT_CHARTERS

// The product lets a volunteer withdraw at any time and notifies organizers (#559), so the
// charter's "48 hours' notice" clause no longer matches the product (#569, owner decision
// 2026-10-05): it now asks for a warning "as soon as possible" instead.
describe("buildVolunteerCharter", () => {
  it("no longer asks for 48 hours' notice", () => {
    expect(DEFAULT_VOLUNTEER_CHARTER).not.toContain("48 heures")
  })

  it("asks to warn as soon as possible instead", () => {
    expect(DEFAULT_VOLUNTEER_CHARTER).toContain("Si tu ne peux plus venir, tu nous préviens dès que possible.")
  })

  // Read before accepting, and a shift may still need approval: nobody is in the team yet.
  it("thanks for the offer without welcoming into the team", () => {
    for (const text of [WITH, WITHOUT]) {
      expect(text.startsWith("Merci de proposer ton aide\u00a0!")).toBe(true)
      expect(text).not.toContain("Bienvenue")
    }
  })

  // The rules differ between Switzerland, France, Belgium and Canada.
  it("holds in every country: what to check, never who is liable, no national scheme", () => {
    for (const text of [WITH, WITHOUT]) {
      expect(text).toContain("ta propre assurance")
      expect(text).toMatch(/pose-nous la question/)
      expect(text).not.toMatch(/réponds|responsable d|LAA|AVS|CNESST|sécurité sociale|mutuelle/i)
    }
  })

  it("speaks to the volunteer as « tu », and names no organisation (a renaming must not change the text)", () => {
    for (const text of [WITH, WITHOUT]) {
      expect(text).toContain("Voici sur quoi on se met d'accord entre toi et l'association qui organise l'événement («\u00a0nous\u00a0»).")
      expect(text).not.toMatch(/l'organisation|personne bénévole|A été convenu|LAA|\bvous\b/i)
    }
  })

  it("ends with the paragraph matching the switch", () => {
    expect(WITH.endsWith(INSURANCE_CLAUSE_WITH_ORG_RC)).toBe(true)
    expect(WITHOUT.endsWith(INSURANCE_CLAUSE_WITHOUT_ORG_RC)).toBe(true)
    expect(WITH).not.toContain(INSURANCE_CLAUSE_WITHOUT_ORG_RC)
    expect(WITHOUT).not.toContain(INSURANCE_CLAUSE_WITH_ORG_RC)
  })

  it("uses the owner-approved wording", () => {
    expect(INSURANCE_CLAUSE_WITH_ORG_RC).toBe("Notre assurance responsabilité civile couvre les dommages causés à d'autres personnes ou à leurs biens pendant les activités bénévoles. Elle ne couvre pas toujours les accidents dont tu serais toi-même victime\u00a0: vérifie que ta propre assurance les prend en charge, et pose-nous la question si tu as un doute.")
    expect(INSURANCE_CLAUSE_WITHOUT_ORG_RC).toBe("Nous ne fournissons pas d'assurance responsabilité civile pour ces activités. Avant de venir, vérifie que ta propre assurance couvre les dommages que tu pourrais causer à d'autres personnes ou à leurs biens, ainsi que tes propres accidents. Si tu as un doute, pose-nous la question.")
  })

  // Regression: the « with insurance » version said the RC covered the volunteer.
  it("never says the volunteer is covered by the organization's RC", () => {
    expect(WITH).not.toContain("sera couverte")
    expect(WITHOUT).not.toContain("sera couverte")
  })
})

describe("resolveCharterText", () => {
  it("is the default for the insurance choice when the organization never customized it", () => {
    expect(resolveCharterText(null, true)).toBe(DEFAULT_VOLUNTEER_CHARTER)
    expect(resolveCharterText(null, false)).toBe(WITHOUT)
  })

  // Regression: the switch off still showed (and hashed) the « with insurance » default.
  it("follows the switch when it is off", () => {
    expect(resolveCharterText(undefined, false)).toContain(INSURANCE_CLAUSE_WITHOUT_ORG_RC)
    expect(resolveCharterText(undefined, false)).not.toContain(INSURANCE_CLAUSE_WITH_ORG_RC)
  })

  it("is the organization's own text otherwise, a saved old default included (never rewritten)", () => {
    expect(resolveCharterText("Notre convention à nous", false)).toBe("Notre convention à nous")
    expect(resolveCharterText(OLDEST.withOrgInsurance, false)).toBe(OLDEST.withOrgInsurance)
  })
})

describe("matchDefaultCharter", () => {
  it("recognises both current defaults", () => {
    expect(matchDefaultCharter(WITH)).toEqual({ hasOrgInsurance: true, legacy: false })
    expect(matchDefaultCharter(WITHOUT)).toEqual({ hasOrgInsurance: false, legacy: false })
  })

  // Organisations that saved the old default without editing it are not « customised ».
  it("recognises the old default texts, verbatim as they were before the fix", () => {
    expect(OLDEST.withOrgInsurance).toContain(LEGACY_INSURANCE_CLAUSE_WITH_ORG_RC)
    expect(OLDEST.withOrgInsurance).toContain("- À s'assurer d'une couverture accidents personnelle adéquate (LAA).")
    expect(OLDEST.withoutOrgInsurance).toContain(LEGACY_INSURANCE_CLAUSE_WITHOUT_ORG_RC)
    expect(matchDefaultCharter(OLDEST.withOrgInsurance)).toEqual({ hasOrgInsurance: true, legacy: true })
    expect(matchDefaultCharter(OLDEST.withoutOrgInsurance)).toEqual({ hasOrgInsurance: false, legacy: true })
  })

  it("recognises the formal default texts of 2026 too", () => {
    expect(matchDefaultCharter(FORMAL.withOrgInsurance)).toEqual({ hasOrgInsurance: true, legacy: true })
    expect(matchDefaultCharter(FORMAL.withoutOrgInsurance)).toEqual({ hasOrgInsurance: false, legacy: true })
    expect(charterTextAfterToggle(FORMAL.withOrgInsurance, true)).toEqual({ text: WITH, kept: false })
  })

  // The fingerprints recorded with real acceptances: a former text that moves by one character is
  // no longer recognised.
  it("keeps every former default to the character", () => {
    expect([FORMAL.withOrgInsurance, FORMAL.withoutOrgInsurance, OLDEST.withOrgInsurance, OLDEST.withoutOrgInsurance].map(hashCharterText)).toEqual([
      "5d44053bf790c1e917984b46f6f818e02cb525001f02bdefb32991cbb30a2e11",
      "e0b0295f157bff2a5690efc42738e779db6bc51639388878c7072b665d63a2b4",
      "241e171634d39aed15fce32fbf9606aae5a802453b850c0ebd9619d28343846d",
      "999da9ec7256bf2f1433f642048f65fe3797ef199f46433dd5e36a54ebe3f77b",
    ])
  })

  it("ignores line endings and surrounding blanks, but not a wording change", () => {
    expect(matchDefaultCharter(`\n${WITH.replace(/\n/g, "\r\n")}  \n`)).toEqual({ hasOrgInsurance: true, legacy: false })
    expect(matchDefaultCharter(WITH.replace("bienveillante", "chaleureuse"))).toBeNull()
  })

  it("isCustomizedCharter is true only for a text that is none of the defaults", () => {
    expect(isCustomizedCharter(WITH)).toBe(false)
    expect(isCustomizedCharter(OLDEST.withoutOrgInsurance)).toBe(false)
    expect(isCustomizedCharter("Notre charte")).toBe(true)
  })
})

describe("charterTextAfterToggle", () => {
  it("switches a default text to the other default", () => {
    expect(charterTextAfterToggle(WITH, false)).toEqual({ text: WITHOUT, kept: false })
    expect(charterTextAfterToggle(WITHOUT, true)).toEqual({ text: WITH, kept: false })
  })

  it("gives an old default the current wording", () => {
    expect(charterTextAfterToggle(OLDEST.withOrgInsurance, false)).toEqual({ text: WITHOUT, kept: false })
    expect(charterTextAfterToggle(OLDEST.withoutOrgInsurance, true)).toEqual({ text: WITH, kept: false })
  })

  // Regression: toggling replaced a customised text with the default, losing unsaved edits.
  it("keeps a customised text untouched", () => {
    const custom = WITH.replace("bienveillante", "chaleureuse")
    expect(charterTextAfterToggle(custom, false)).toEqual({ text: custom, kept: true })
    expect(charterTextAfterToggle("Notre charte", true)).toEqual({ text: "Notre charte", kept: true })
  })
})

describe("planInsuranceParagraphUpdate", () => {
  it("replaces just the current paragraph of the other version", () => {
    const custom = WITH.replace("bienveillante", "chaleureuse")
    const plan = planInsuranceParagraphUpdate(custom, false)
    expect(plan).toEqual({
      kind: "replace",
      removed: INSURANCE_CLAUSE_WITH_ORG_RC,
      added: INSURANCE_CLAUSE_WITHOUT_ORG_RC,
      text: WITHOUT.replace("bienveillante", "chaleureuse"),
    })
  })

  it("replaces an old paragraph of either version, even with the same switch position", () => {
    const custom = `Notre charte.\n\n${LEGACY_INSURANCE_CLAUSE_WITH_ORG_RC}\n\nMerci !`
    expect(planInsuranceParagraphUpdate(custom, true)).toMatchObject({ kind: "replace", removed: LEGACY_INSURANCE_CLAUSE_WITH_ORG_RC, text: `Notre charte.\n\n${INSURANCE_CLAUSE_WITH_ORG_RC}\n\nMerci !` })
    const old = `Notre charte.\n\n${LEGACY_INSURANCE_CLAUSE_WITHOUT_ORG_RC}`
    expect(planInsuranceParagraphUpdate(old, true)).toMatchObject({ kind: "replace", removed: LEGACY_INSURANCE_CLAUSE_WITHOUT_ORG_RC, text: `Notre charte.\n\n${INSURANCE_CLAUSE_WITH_ORG_RC}` })
  })

  it("replaces a formal paragraph of either version", () => {
    expect(planInsuranceParagraphUpdate(`Notre charte.\n\n${FORMAL_INSURANCE_CLAUSE_WITH_ORG_RC}`, true)).toMatchObject({ kind: "replace", text: `Notre charte.\n\n${INSURANCE_CLAUSE_WITH_ORG_RC}` })
    expect(planInsuranceParagraphUpdate(`Notre charte.\n\n${FORMAL_INSURANCE_CLAUSE_WITHOUT_ORG_RC}`, true)).toMatchObject({ kind: "replace", text: `Notre charte.\n\n${INSURANCE_CLAUSE_WITH_ORG_RC}` })
  })

  it("appends the paragraph at the end when the text has none", () => {
    expect(planInsuranceParagraphUpdate("Notre charte.\n\n", true)).toEqual({
      kind: "append",
      added: INSURANCE_CLAUSE_WITH_ORG_RC,
      text: `Notre charte.\n\n${INSURANCE_CLAUSE_WITH_ORG_RC}`,
    })
    expect(planInsuranceParagraphUpdate("", false)).toMatchObject({ kind: "append", text: INSURANCE_CLAUSE_WITHOUT_ORG_RC })
  })

  it("has nothing to do when the right paragraph is already there", () => {
    expect(planInsuranceParagraphUpdate(`Notre charte.\n\n${INSURANCE_CLAUSE_WITHOUT_ORG_RC}`, false)).toEqual({ kind: "unchanged" })
  })
})

// An organization without its own text still shows the default charter to volunteers, so the
// read-only settings summary must not say « aucune ».
describe("isVolunteerConventionAsked", () => {
  it("asks for the convention by default, including for an older payload without the field", () => {
    expect(isVolunteerConventionAsked(true)).toBe(true)
    expect(isVolunteerConventionAsked(undefined)).toBe(true)
    expect(isVolunteerConventionAsked(null)).toBe(true)
  })

  it("asks for nothing once the organisation turned the convention off", () => {
    expect(isVolunteerConventionAsked(false)).toBe(false)
  })
})

describe("charterStatusLabel", () => {
  it("reports the default convention when none was customized", () => {
    expect(charterStatusLabel(null)).toBe("par défaut")
    expect(charterStatusLabel(undefined)).toBe("par défaut")
  })

  it("reports a custom convention", () => {
    expect(charterStatusLabel("Notre convention")).toBe("personnalisée")
  })

  it("reports « aucune » when the organisation asks for no convention", () => {
    expect(charterStatusLabel(null, false)).toBe("aucune")
    expect(charterStatusLabel("Notre convention", false)).toBe("aucune")
    expect(charterStatusLabel(undefined, undefined)).toBe("par défaut")
  })
})

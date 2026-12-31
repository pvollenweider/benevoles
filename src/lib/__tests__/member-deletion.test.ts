// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { textsOf } from "@/i18n/testing"
import { frenchAnswers } from "@/i18n/answers"
import { memberDeletionEligibility } from "../member-deletion"

describe("memberDeletionEligibility (#667)", () => {
  it("is eligible for an inactive record with no registration at all", () => {
    expect(memberDeletionEligibility({ active: false, mergedIntoId: null }, 0)).toEqual({ eligible: true })
  })

  it("refuses an active record, whatever its registration count", () => {
    expect(memberDeletionEligibility({ active: true, mergedIntoId: null }, 0)).toEqual({ eligible: false, reason: "active" })
    expect(memberDeletionEligibility({ active: true, mergedIntoId: null }, 3)).toEqual({ eligible: false, reason: "active" })
  })

  it("refuses an inactive record with any registration, whatever its status", () => {
    expect(memberDeletionEligibility({ active: false, mergedIntoId: null }, 1)).toEqual({ eligible: false, reason: "hasRegistrations" })
    expect(memberDeletionEligibility({ active: false, mergedIntoId: null }, 5)).toEqual({ eligible: false, reason: "hasRegistrations" })
  })

  it("refuses a merged tombstone even with no registration (purged by retention instead, #600)", () => {
    expect(memberDeletionEligibility({ active: false, mergedIntoId: "vol-keep" }, 0)).toEqual({ eligible: false, reason: "tombstone" })
  })

  it("the tombstone reason wins even if the tombstone were somehow still active", () => {
    expect(memberDeletionEligibility({ active: true, mergedIntoId: "vol-keep" }, 0)).toEqual({ eligible: false, reason: "tombstone" })
  })
})

describe("why a member can't be deleted, in words", () => {
  it("never puts a capital after a colon: the reason is its own sentence, the one the route answers", () => {
    const days = { days: "30" }
    for (const reason of ["tombstone", "active", "hasRegistrations"] as const) {
      const text = textsOf("memberActivity")(`delete.blocked.${reason}`, days)
      expect(text).toBe(`Suppression impossible. ${frenchAnswers("memberAnswers")(`deletion.${reason}`, days)}`)
      expect(text).not.toMatch(/: [A-ZÉ]/)
    }
    expect(textsOf("memberActivity")("delete.blocked.tombstone", days)).toBe("Suppression impossible. C'est une fiche fusionnée : elle est supprimée automatiquement 30 jours après la fusion.")
  })
})

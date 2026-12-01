// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { minVolunteersSchema } from "../min-volunteers-schema"
import { SHIFT_PLACES_MAX } from "../staffing"

describe("minVolunteersSchema", () => {
  it("accepts whole numbers from 1 to SHIFT_PLACES_MAX, null, and undefined", () => {
    expect(minVolunteersSchema.parse(1)).toBe(1)
    expect(minVolunteersSchema.parse(SHIFT_PLACES_MAX)).toBe(SHIFT_PLACES_MAX)
    expect(minVolunteersSchema.parse(null)).toBeNull()
    expect(minVolunteersSchema.parse(undefined)).toBeUndefined()
  })

  it.each([
    [0, "Le minimum est d'au moins 1 personne. Laissez le champ vide pour ne pas fixer de minimum."],
    [-1, "Le minimum est d'au moins 1 personne. Laissez le champ vide pour ne pas fixer de minimum."],
    [SHIFT_PLACES_MAX + 1, `Le minimum ne peut pas dépasser ${SHIFT_PLACES_MAX} personnes.`],
    [1.5, "Le minimum est un nombre entier de personnes. Laissez le champ vide pour ne pas fixer de minimum."],
  ])("refuses %s with the expected message", (value, expectedMessage) => {
    const result = minVolunteersSchema.safeParse(value)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues[0]?.message).toBe(expectedMessage)
  })

  it("refuses NaN", () => {
    // z.number() rejects NaN before superRefine runs; the message belongs to Zod and is not pinned.
    expect(minVolunteersSchema.safeParse(Number.NaN).success).toBe(false)
  })
})

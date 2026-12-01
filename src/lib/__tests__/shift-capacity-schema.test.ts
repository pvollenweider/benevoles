// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { shiftCapacitySchema } from "../shift-capacity-schema"
import { SHIFT_PLACES_MAX } from "../staffing"

describe("shiftCapacitySchema", () => {
  it("accepts whole numbers from 1 to SHIFT_PLACES_MAX", () => {
    expect(shiftCapacitySchema.parse(1)).toBe(1)
    expect(shiftCapacitySchema.parse(SHIFT_PLACES_MAX)).toBe(SHIFT_PLACES_MAX)
  })

  it.each([
    [0, "Indiquez au moins une personne par créneau."],
    [-1, "Indiquez au moins une personne par créneau."],
    [SHIFT_PLACES_MAX + 1, `Un créneau ne peut pas dépasser ${SHIFT_PLACES_MAX} places.`],
    [1.5, "Les places sont un nombre entier de personnes."],
  ])("refuses %s with the expected message", (value, expectedMessage) => {
    const result = shiftCapacitySchema.safeParse(value)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues[0]?.message).toBe(expectedMessage)
  })

  it("refuses NaN", () => {
    // z.number() rejects NaN before superRefine runs; the message belongs to Zod and is not pinned.
    expect(shiftCapacitySchema.safeParse(Number.NaN).success).toBe(false)
  })
})

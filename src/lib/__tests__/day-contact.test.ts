// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { z } from "zod"
import {
  DAY_CONTACT_NAME_MAX,
  DAY_CONTACT_PHONE_MAX,
  dayContactSchema,
} from "../day-contact"

const schema = z.object(dayContactSchema)

describe("dayContactSchema", () => {
  it("trims non-empty strings and keeps padded text within the trimmed limit", () => {
    const atLimit = "a".repeat(DAY_CONTACT_NAME_MAX)
    expect(schema.parse({ dayContactName: "  Anna  ", dayContactPhone: "  +41 79 111 11 11  " })).toEqual({
      dayContactName: "Anna",
      dayContactPhone: "+41 79 111 11 11",
    })
    expect(schema.parse({ dayContactName: `  ${atLimit}  ` })).toEqual({ dayContactName: atLimit })
  })

  it("turns empty or blank values into null and keeps null as null", () => {
    expect(schema.parse({ dayContactName: "", dayContactPhone: "   " })).toEqual({
      dayContactName: null,
      dayContactPhone: null,
    })
    expect(schema.parse({ dayContactName: null, dayContactPhone: null })).toEqual({
      dayContactName: null,
      dayContactPhone: null,
    })
  })

  it("omits missing keys from the output object while preserving explicit undefined values", () => {
    // toStrictEqual distinguishes absent keys from undefined-valued keys
    expect(schema.parse({})).toStrictEqual({})
    expect(schema.parse({ dayContactName: undefined, dayContactPhone: undefined })).toStrictEqual({
      dayContactName: undefined,
      dayContactPhone: undefined,
    })
  })

  it("accepts values up to the name and phone caps and refuses one character over", () => {
    expect(schema.safeParse({ dayContactName: "a".repeat(DAY_CONTACT_NAME_MAX) }).success).toBe(true)
    expect(schema.safeParse({ dayContactName: "a".repeat(DAY_CONTACT_NAME_MAX + 1) }).success).toBe(false)

    expect(schema.safeParse({ dayContactPhone: "1".repeat(DAY_CONTACT_PHONE_MAX) }).success).toBe(true)
    expect(schema.safeParse({ dayContactPhone: "1".repeat(DAY_CONTACT_PHONE_MAX + 1) }).success).toBe(false)
  })
})

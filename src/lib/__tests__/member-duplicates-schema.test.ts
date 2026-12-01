// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { dismissDuplicateSchema } from "../member-duplicates-schema"

const valid = { volunteerIdA: "vol-a", volunteerIdB: "vol-b", signals: ["name"] }

describe("dismissDuplicateSchema", () => {
  it("accepts a pair with one known signal", () => {
    expect(dismissDuplicateSchema.parse(valid)).toEqual(valid)
  })

  it("accepts the five known signal kinds together", () => {
    const signals = ["name", "phone", "email", "address_to_verify", "birth_date"]
    expect(dismissDuplicateSchema.parse({ ...valid, signals }).signals).toEqual(signals)
  })

  it.each(["name", "phone", "email", "address_to_verify", "birth_date"])("accepts the signal kind %s", (kind) => {
    expect(dismissDuplicateSchema.safeParse({ ...valid, signals: [kind] }).success).toBe(true)
  })

  it.each(["volunteerIdA", "volunteerIdB"])("requires %s", (field) => {
    const body: Record<string, unknown> = { ...valid }
    delete body[field]
    expect(dismissDuplicateSchema.safeParse(body).success).toBe(false)
  })

  it.each(["volunteerIdA", "volunteerIdB"])("refuses an empty %s", (field) => {
    expect(dismissDuplicateSchema.safeParse({ ...valid, [field]: "" }).success).toBe(false)
  })

  it("refuses a non-string id", () => {
    expect(dismissDuplicateSchema.safeParse({ ...valid, volunteerIdA: 42 }).success).toBe(false)
  })

  it("refuses an empty signals list", () => {
    expect(dismissDuplicateSchema.safeParse({ ...valid, signals: [] }).success).toBe(false)
  })

  it("refuses a missing signals list", () => {
    const body = { volunteerIdA: valid.volunteerIdA, volunteerIdB: valid.volunteerIdB }
    expect(dismissDuplicateSchema.safeParse(body).success).toBe(false)
  })

  it.each(["fingerprint", "Name", ""])("refuses the unknown signal kind %j", (kind) => {
    expect(dismissDuplicateSchema.safeParse({ ...valid, signals: [kind] }).success).toBe(false)
  })

  it("refuses a list mixing a known and an unknown kind", () => {
    expect(dismissDuplicateSchema.safeParse({ ...valid, signals: ["name", "iban"] }).success).toBe(false)
  })
})

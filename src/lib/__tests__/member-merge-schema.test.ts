// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { mergeRequestSchema } from "../member-merge-schema"
import { MERGEABLE_FIELDS } from "../member-merge"

describe("mergeRequestSchema", () => {
  it("defaults a missing choices object to {}", () => {
    expect(mergeRequestSchema.parse({ otherId: "vol-b" })).toEqual({ otherId: "vol-b", choices: {} })
  })

  it("accepts a partial fields map", () => {
    const body = { otherId: "vol-b", choices: { fields: { email: "absorb", phone: "keep" } } }
    expect(mergeRequestSchema.parse(body).choices.fields).toEqual({ email: "absorb", phone: "keep" })
  })

  it("accepts every mergeable field", () => {
    const fields = Object.fromEntries(MERGEABLE_FIELDS.map((f) => [f, "keep"]))
    expect(mergeRequestSchema.safeParse({ otherId: "vol-b", choices: { fields } }).success).toBe(true)
  })

  it("accepts an empty fields map", () => {
    expect(mergeRequestSchema.safeParse({ otherId: "vol-b", choices: { fields: {} } }).success).toBe(true)
  })

  it("refuses an unknown field name with « Champ de fusion inconnu »", () => {
    const result = mergeRequestSchema.safeParse({ otherId: "vol-b", choices: { fields: { nickname: "keep" } } })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues[0]?.message).toBe("Champ de fusion inconnu")
  })

  it("refuses a known field with a choice other than keep or absorb", () => {
    expect(mergeRequestSchema.safeParse({ otherId: "vol-b", choices: { fields: { email: "merge" } } }).success).toBe(
      false,
    )
  })

  it("refuses an empty otherId", () => {
    expect(mergeRequestSchema.safeParse({ otherId: "" }).success).toBe(false)
  })

  it("refuses a missing otherId", () => {
    expect(mergeRequestSchema.safeParse({ choices: {} }).success).toBe(false)
  })

  it.each(["keep", "absorb", "concatenate"])("accepts the notesMode %s", (notesMode) => {
    expect(mergeRequestSchema.safeParse({ otherId: "vol-b", choices: { notesMode } }).success).toBe(true)
  })

  it("refuses an unknown notesMode", () => {
    expect(mergeRequestSchema.safeParse({ otherId: "vol-b", choices: { notesMode: "replace" } }).success).toBe(false)
  })

  it("accepts conflict maps and sendLinksToKeptAddress", () => {
    const choices = {
      registrationConflicts: { "reg-1": "keep" },
      answerConflicts: { "ans-1": "absorb" },
      inviteConflicts: { "inv-1": "keep" },
      sendLinksToKeptAddress: true,
    }
    expect(mergeRequestSchema.parse({ otherId: "vol-b", choices }).choices).toEqual(choices)
  })

  it("refuses a conflict choice other than keep or absorb", () => {
    const body = { otherId: "vol-b", choices: { registrationConflicts: { "reg-1": "both" } } }
    expect(mergeRequestSchema.safeParse(body).success).toBe(false)
  })
})

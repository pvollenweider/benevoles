// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { REPLACEMENT_HEADINGS, REPLACEMENT_REFUSALS, REPLACEMENT_TITLES, refusalOutcome, replacementPageState } from "@/lib/replacement-call"

const open = { found: true, orgOpen: true, callable: true, mine: null, free: true }

describe("replacementPageState (#1927)", () => {
  it.each([
    ["open", {}],
    ["gone", { found: false, orgOpen: false }],
    ["unavailable", { orgOpen: false, mine: "active" }],
    ["active", { mine: "active", callable: false, free: false }],
    ["requested", { mine: "requested", free: false }],
    ["closed", { callable: false, free: false }],
    ["full", { free: false }],
    ["pending", { mine: "waiting", free: false }],
    ["pending", { mine: "offered" }],
    ["pending", { mine: "unconfirmed" }],
  ])("is %s for %o", (state, change) => {
    expect(replacementPageState({ ...open, ...change })).toBe(state)
  })
})

describe("refusalOutcome (#1927)", () => {
  it("replaces the page when the place or the link is over", () => {
    expect(refusalOutcome("full")).toEqual({ view: "full" })
    expect(refusalOutcome("waitlist")).toEqual({ view: "full" })
    expect(refusalOutcome("closed")).toEqual({ view: "closed" })
    expect(refusalOutcome("not_in_pool")).toEqual({ view: "gone" })
  })
  it("says why for a refusal about the person", () => {
    for (const reason of Object.keys(REPLACEMENT_REFUSALS) as (keyof typeof REPLACEMENT_REFUSALS)[]) {
      expect(refusalOutcome(reason)).toEqual({ view: "refused", text: REPLACEMENT_REFUSALS[reason] })
    }
  })
  it("keeps the form when trying again can help", () => {
    expect(refusalOutcome("busy")).toHaveProperty("error")
    expect(refusalOutcome("convention")).toHaveProperty("error")
  })
  it("gives every view its own heading and tab title", () => {
    expect(new Set(Object.values(REPLACEMENT_HEADINGS)).size).toBe(Object.keys(REPLACEMENT_HEADINGS).length)
    expect(Object.values(REPLACEMENT_TITLES).every(Boolean)).toBe(true)
  })
})

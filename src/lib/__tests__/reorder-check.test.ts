// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { orderMatchesLive } from "../reorder-check"

describe("orderMatchesLive (#1858)", () => {
  it("accepts the same items in another order", () => {
    expect(orderMatchesLive(["b", "a", "c"], ["a", "b", "c"], "exact")).toBe(true)
    expect(orderMatchesLive(["b", "a", "c"], ["a", "b", "c"], "covers")).toBe(true)
  })
  it("refuses a list missing a live item, which would keep its old position", () => {
    expect(orderMatchesLive(["b", "a"], ["a", "b", "c"], "exact")).toBe(false)
    expect(orderMatchesLive(["b", "a"], ["a", "b", "c"], "covers")).toBe(false)
  })
  it("refuses a repeated item", () => {
    expect(orderMatchesLive(["a", "a", "b"], ["a", "b"], "exact")).toBe(false)
    expect(orderMatchesLive(["a", "a", "b"], ["a", "b"], "covers")).toBe(false)
  })
  it("refuses an unknown item in exact mode, allows it in covers mode", () => {
    expect(orderMatchesLive(["a", "b", "gone"], ["a", "b"], "exact")).toBe(false)
    expect(orderMatchesLive(["a", "b", "gone"], ["a", "b"], "covers")).toBe(true)
  })
  it("accepts an empty list only when nothing is live", () => {
    expect(orderMatchesLive([], [], "exact")).toBe(true)
    expect(orderMatchesLive([], ["a"], "covers")).toBe(false)
  })
})

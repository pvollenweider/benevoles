// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"
import { createStepRunner, failedStepsOf } from "../cleanup-steps"

describe("createStepRunner (#1832)", () => {
  it("returns a step's result, or its fallback once reported when it throws", async () => {
    const reported: string[] = []
    const { step, failedSteps } = createStepRunner((name) => () => { reported.push(name) })
    expect(await step("a", async () => ({ count: 3 }), { count: 0 })).toEqual({ count: 3 })
    expect(await step("b", async () => { throw new Error("down") }, { count: 0 })).toEqual({ count: 0 })
    expect(await step("c", async () => 7, 0)).toBe(7)
    expect(failedSteps).toEqual(["b"])
    expect(reported).toEqual(["cleanup.b"])
  })

  it("lists a step that fails several times once, and reports each failure", async () => {
    const report = vi.fn(() => () => {})
    const { step, failedSteps } = createStepRunner(report)
    for (let i = 0; i < 3; i++) await step("summary", async () => { throw new Error("x") }, undefined)
    expect(failedSteps).toEqual(["summary"])
    expect(report).toHaveBeenCalledTimes(3)
  })
})

describe("failedStepsOf", () => {
  it("reads the failed steps a result lists, and nothing from anything else", () => {
    expect(failedStepsOf({ failedSteps: ["a", 2, "b"] })).toEqual(["a", "b"])
    expect(failedStepsOf({ failedSteps: [] })).toEqual([])
    expect(failedStepsOf({ deleted: 1 })).toEqual([])
    expect(failedStepsOf(null)).toEqual([])
    expect(failedStepsOf(new Response("{}"))).toEqual([])
  })
})

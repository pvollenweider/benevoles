// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { withSegmentTimes } from "../english-times"

describe("the English texts of a video (videos/en)", () => {
  it("keep their text when a new render gives new times", () => {
    const file = { revision: 2, segments: [{ id: "a", startMs: 0, endMs: 10, text: "Hi" }, { id: "b", startMs: 10, endMs: 20, text: "Bye" }] }
    expect(withSegmentTimes(file, { a: { startMs: 5.4, endMs: 15.2 } })).toEqual({ revision: 2, segments: [{ id: "a", startMs: 5, endMs: 15, text: "Hi" }, { id: "b", startMs: 10, endMs: 20, text: "Bye" }] })
  })
})

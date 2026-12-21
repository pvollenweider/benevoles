// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"
vi.mock("../prisma-org", () => ({}))
import { reportPeriod } from "../organisation-report-data"

const now = new Date("2026-12-21T10:00:00Z")

describe("report period from the query (#1939)", () => {
  it("defaults to the last twelve months", () => {
    expect(reportPeriod(undefined, undefined, now, "Europe/Zurich")).toEqual({ from: "2025-12-21", to: "2026-12-21" })
  })
  it("keeps a valid period", () => {
    expect(reportPeriod("2026-01-01", "2026-12-31", now, "Europe/Zurich")).toEqual({ from: "2026-01-01", to: "2026-12-31" })
  })
  it("refuses an end before the start, a missing bound, a malformed or impossible date, never throwing", () => {
    for (const [from, to] of [["2026-12-31", "2026-01-01"], ["2026-01-01", undefined], ["2026-1-1", "2026-12-31"], ["2026-13-01", "2026-12-31"], ["2026-02-30", "2026-03-01"]] as const)
      expect(reportPeriod(from, to, now, "Europe/Zurich"), `${from} ${to}`).toBe("invalid")
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { holdResponseFloor, withResponseFloor, RESPONSE_FLOOR_MS, RESPONSE_JITTER_MS } from "../response-floor"

// SEC-008: the known-address path does database work the unknown one skips, so it answered
// measurably slower. Both now answer no sooner than the floor.
describe("response floor", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const elapsedOf = async (work: () => Promise<unknown>) => {
    const t0 = performance.now()
    const p = work()
    await vi.runAllTimersAsync()
    await p
    return performance.now() - t0
  }

  it("holds a fast answer up to the floor, the same for a slow-to-write and a fast-to-skip path", async () => {
    const fast = await elapsedOf(() => withResponseFloor(async () => Response.json({ ok: true }), { floorMs: 600, jitterMs: 0 }))
    const slow = await elapsedOf(() => withResponseFloor(async () => {
      await new Promise((r) => setTimeout(r, 120)) // the database write of the known address
      return Response.json({ ok: true })
    }, { floorMs: 600, jitterMs: 0 }))
    expect(fast).toBeGreaterThanOrEqual(600)
    expect(slow).toBeGreaterThanOrEqual(600)
    expect(Math.abs(fast - slow)).toBeLessThan(5)
  })

  it("does not slow an answer that already took longer than the floor", async () => {
    const elapsed = await elapsedOf(() => withResponseFloor(async () => {
      await new Promise((r) => setTimeout(r, 900))
      return Response.json({ ok: true })
    }, { floorMs: 600, jitterMs: 0 }))
    expect(elapsed).toBeGreaterThanOrEqual(900)
    expect(elapsed).toBeLessThan(910)
  })

  it("adds a bounded random delay on top of the floor", async () => {
    const seen = new Set<number>()
    for (let i = 0; i < 25; i++) {
      const t = await elapsedOf(() => holdResponseFloor(performance.now()))
      expect(t).toBeGreaterThanOrEqual(RESPONSE_FLOOR_MS)
      expect(t).toBeLessThanOrEqual(RESPONSE_FLOOR_MS + RESPONSE_JITTER_MS + 1)
      seen.add(Math.round(t))
    }
    expect(seen.size).toBeGreaterThan(1)
  })

  it("does not hold an error answer: it does not depend on whether an address is known", async () => {
    const elapsed = await elapsedOf(() => withResponseFloor(async () => Response.json({ error: "Email invalide." }, { status: 400 }), { floorMs: 600, jitterMs: 0 }))
    expect(elapsed).toBeLessThan(5)
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { handoverExpiry, handoverNeedsApproval, handoverTermsHash, HANDOVER_REFUSAL_TEXT, splitHandoverDates } from "../series-handover"

const TZ = "Europe/Zurich"
const reg = (id: string, day: string, status = "active", startTime = "18:00") => ({ id, status, shift: { id: `s-${id}`, date: day, startTime, endTime: "22:00" } })

describe("splitHandoverDates (#1923, lot 5d)", () => {
  const now = new Date("2031-03-01T08:00:00Z")

  it("passes the confirmed dates ahead, soonest first, and drops waitlist entries and requests", () => {
    const out = splitHandoverDates([reg("c", "2031-03-18"), reg("a", "2031-03-04"), reg("w", "2031-03-11", "waiting"), reg("r", "2031-03-25", "requested")], null, TZ, now)
    expect(out.transfer.map((r) => r.id)).toEqual(["a", "c"])
    expect(out.dropped.map((r) => r.id)).toEqual(["w", "r"])
    expect(out.kept).toEqual([])
  })

  it("keeps with the holder a confirmed date past the event's cancellation deadline", () => {
    const out = splitHandoverDates([reg("soon", "2031-03-04"), reg("later", "2031-03-18")], { cancelDeadlineDays: 7 }, TZ, now)
    expect(out.kept.map((r) => r.id)).toEqual(["soon"])
    expect(out.transfer.map((r) => r.id)).toEqual(["later"])
  })

  it("leaves out a shift already started: it is history", () => {
    const started = new Date("2031-03-04T17:30:00Z") // 18:30 in Zurich
    const out = splitHandoverDates([reg("today", "2031-03-04"), reg("next", "2031-03-11")], null, TZ, started)
    expect(out.transfer.map((r) => r.id)).toEqual(["next"])
    expect(out.kept).toEqual([])
    expect(out.dropped).toEqual([])
  })
})

describe("handover terms, expiry and approval", () => {
  it("hashes the same dates the same way, whatever their order, and differently once one goes or changes", () => {
    const d = (day: string, over: Record<string, string> = {}) => ({ id: `r-${day}`, shiftId: `s-${day}`, day, startTime: "18:00", endTime: "22:00", ...over })
    expect(handoverTermsHash("s1", [d("2031-03-11"), d("2031-03-04")])).toBe(handoverTermsHash("s1", [d("2031-03-04"), d("2031-03-11")]))
    expect(handoverTermsHash("s1", [d("2031-03-04")])).not.toBe(handoverTermsHash("s1", [d("2031-03-04"), d("2031-03-11")]))
    expect(handoverTermsHash("s1", [d("2031-03-04")])).not.toBe(handoverTermsHash("s2", [d("2031-03-04")]))
    // Same day, other hours or another shift: the person reads again.
    expect(handoverTermsHash("s1", [d("2031-03-04")])).not.toBe(handoverTermsHash("s1", [d("2031-03-04", { startTime: "19:00" })]))
    expect(handoverTermsHash("s1", [d("2031-03-04")])).not.toBe(handoverTermsHash("s1", [d("2031-03-04", { shiftId: "other" })]))
  })

  it("expires after seven days", () => {
    expect(handoverExpiry(new Date("2031-03-01T08:00:00Z")).toISOString()).toBe("2031-03-08T08:00:00.000Z")
  })

  it("needs an organiser when the event asks it for swaps or a date is « sur validation »", () => {
    expect(handoverNeedsApproval({ eventApproval: false, anyRequested: false })).toBe(false)
    expect(handoverNeedsApproval({ eventApproval: true, anyRequested: false })).toBe(true)
    expect(handoverNeedsApproval({ eventApproval: false, anyRequested: true })).toBe(true)
  })

  it("has a sentence for every refusal", () => {
    for (const text of Object.values(HANDOVER_REFUSAL_TEXT)) expect(text).toMatch(/\.$/)
  })
})

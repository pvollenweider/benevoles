// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { hasWaitlist, replacementAudience } from "@/lib/replacement-send"
import type { OpenShift, PoolMember } from "@/lib/open-shifts"

const bar: OpenShift = { id: "bar", roleName: "Bar", label: "Bar", date: "2031-07-03", startTime: "18:00", endTime: "20:00", placesLeft: 1 }
const held = { id: "held", roleName: "Montage", label: "Montage", date: "2031-07-03", startTime: "08:00", endTime: "10:00" }
const clash = { id: "clash", roleName: "Caisse", label: "Caisse", date: "2031-07-03", startTime: "19:00", endTime: "21:00" }
const member = (id: string, extra: Partial<PoolMember> = {}): PoolMember => ({ id, firstName: id, lastName: "Favre", hasEmail: true, active: true, tags: [], ...extra })
const on = (volunteerId: string, shiftId = "held", status = "active") => ({ volunteerId, shiftId, status })
const run = (over: Partial<Parameters<typeof replacementAudience>[0]> = {}) => {
  const out = replacementAudience({ shift: bar, pool: ["a"], eventShifts: [bar, held, clash], members: [member("a")], registrations: [on("a")], declines: [], absences: [], ...over })
  return { to: out.recipients.map((m) => m.id), out: out.leftOut.map((l) => [l.member.id, l.reason]) }
}

describe("replacementAudience (#1927)", () => {
  it("writes to those who agreed only, by name", () => {
    expect(run({ pool: ["b", "a"], members: [member("b"), member("c"), member("a")], registrations: [on("a"), on("b"), on("c")] })).toEqual({ to: ["a", "b"], out: [] })
  })
  it.each([
    ["no_place", { registrations: [] }],
    ["inactive", { members: [member("a", { active: false })] }],
    ["no_email", { members: [member("a", { hasEmail: false })] }],
    ["already", { registrations: [on("a"), on("a", "bar", "waiting")] }],
    ["reserved", { shift: { ...bar, reservedTags: ["caisse"] } }],
    ["age", { shift: { ...bar, minAge: 18 }, members: [member("a", { birthDate: "2020-01-01" })] }],
    ["age", { shift: { ...bar, minAge: 18 } }],
    ["no_place", { registrations: [on("a", "held", "unconfirmed")] }],
    ["role_limit", { obstacle: () => "role_limit" as const }],
    ["absent", { absences: [{ volunteerId: "a", fromDay: "2031-07-01", untilDay: "2031-07-05" }] }],
    ["overlap", { registrations: [on("a", "clash")] }],
    ["declined", { declines: [{ volunteerId: "a", shiftId: "bar", declinedAt: new Date() }] }],
  ])("leaves someone out: %s", (reason, over) => {
    expect(run(over)).toEqual({ to: [], out: [["a", reason]] })
  })
  it("is not held back by a waitlist entry on another shift", () => {
    expect(run({ registrations: [on("a"), on("a", "clash", "waiting")] }).to).toEqual(["a"])
    expect(run({ registrations: [on("a"), on("a", "clash", "unconfirmed")] }).out).toEqual([["a", "overlap"]])
  })
  it("accepts an overlap the event allows, and a « Je ne peux pas » for another shift", () => {
    expect(run({ registrations: [on("a", "clash")], eventOverlapsAllowed: true }).to).toEqual(["a"])
    expect(run({ declines: [{ volunteerId: "a", shiftId: "held", declinedAt: new Date() }] }).to).toEqual(["a"])
  })
  it("sees a waitlist on this shift only", () => {
    expect(hasWaitlist([on("a", "bar", "waiting")], "bar")).toBe(true)
    expect(hasWaitlist([on("a", "held", "waiting"), on("b", "bar")], "bar")).toBe(false)
  })
})

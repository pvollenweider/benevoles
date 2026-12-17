// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { checkProposal, operationsDigest, sameBaseline, stableStringify, civilToday } from "@/lib/mcp-change-proposals"

/**
 * Event changes proposed by an MCP assistant (#1742, lot 5a): the checks made when the assistant
 * proposes, and again under the locks when the organiser applies.
 */

const NOW = new Date("2027-06-01T10:00:00Z")
const day = (s: string) => new Date(`${s}T00:00:00.000Z`)

type Shift = { id: string; eventId: string; label: string; date: Date; startTime: string; endTime: string; capacity: number; minVolunteers: number | null; waitlistEnabled: boolean; requiresApproval: boolean; instructions: string | null; status: string; roleName: string; sectorId: string | null; updatedAt: Date }

function fakeDb(opts: { event?: Record<string, unknown> | null; sectors?: { id: string; name: string; archivedAt: Date | null }[]; shifts?: Shift[]; committed?: Record<string, number> } = {}) {
  const event = opts.event === null ? null : { id: "ev-1", organizationId: "org-a", startDate: day("2027-06-10"), endDate: day("2027-06-12"), personalDataAnonymizedAt: null, sectorsAdoptedAt: day("2027-01-01"), sectorsEnabled: true, organization: { timeZone: "Europe/Zurich" }, ...opts.event }
  const shifts = opts.shifts ?? []
  return {
    event: { findFirst: async ({ where }: { where: { id: string; organizationId: string } }) => (event && where.id === event.id && where.organizationId === event.organizationId ? event : null) },
    sector: { findMany: async () => opts.sectors ?? [] },
    shift: {
      findMany: async ({ where }: { where: { id?: { in: string[] }; eventId: string; status?: unknown } }) =>
        shifts.filter((s) => s.eventId === where.eventId && (!where.id || where.id.in.includes(s.id)) && (!where.status || s.status !== "cancelled")),
    },
    registration: {
      groupBy: async ({ where }: { where: { shiftId: { in: string[] } } }) =>
        where.shiftId.in.filter((id) => opts.committed?.[id]).map((id) => ({ shiftId: id, _count: { _all: opts.committed![id] } })),
    },
  }
}

const shift = (over: Partial<Shift> = {}): Shift => ({ id: "sh-1", eventId: "ev-1", label: "Service", date: day("2027-06-11"), startTime: "17:00", endTime: "21:00", capacity: 4, minVolunteers: null, waitlistEnabled: false, requiresApproval: false, instructions: null, status: "open", roleName: "Buvette", sectorId: null, updatedAt: day("2027-05-01"), ...over })

describe("checkProposal", () => {
  it("accepts a valid proposal and previews it, rescheduled shifts with people listed", async () => {
    const db = fakeDb({ shifts: [shift(), shift({ id: "sh-2", label: "Montage", roleName: "Montage" })], committed: { "sh-1": 3 } })
    const r = await checkProposal(db, "org-a", "ev-1", [
      { op: "create_sector", ref: "bar", name: " Bar  du soir " },
      { op: "create_shift", roleName: "Bar", label: "Nuit", date: "2027-06-11", startTime: "22:00", endTime: "04:00", capacity: 2, minVolunteers: 2, sectorRef: "bar" },
      { op: "update_shift", shiftId: "sh-1", set: { capacity: 5, endTime: "22:00" } },
      { op: "update_shift", shiftId: "sh-2", set: { label: "Montage du matin" } },
    ], NOW)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.preview).toMatchObject({ sectorsCreated: 1, shiftsCreated: 1, shiftsEdited: 2 })
    expect(r.preview.rescheduledWithPeople).toEqual([{ shiftId: "sh-1", label: "Service", date: "2027-06-11", people: 3 }])
    expect(r.baseline.shifts["sh-1"]).toEqual({ fields: { capacity: 4, endTime: "21:00", date: "2027-06-11", startTime: "17:00" }, status: "open", committed: 3 })
    // A label edit does not depend on how many people hold the shift.
    expect(r.baseline.shifts["sh-2"].committed).toBeNull()
  })

  it("refuses places under the people holding the shift, a minimum over the places, a day outside the event", async () => {
    const db = fakeDb({ shifts: [shift()], committed: { "sh-1": 3 } })
    const r = await checkProposal(db, "org-a", "ev-1", [
      { op: "update_shift", shiftId: "sh-1", set: { capacity: 2 } },
    ], NOW)
    expect(r).toEqual({ ok: false, problems: [{ index: 0, message: expect.stringContaining("3 personnes tiennent déjà ce créneau") }] })
    const r2 = await checkProposal(fakeDb(), "org-a", "ev-1", [
      { op: "create_shift", roleName: "Bar", label: "x", date: "2027-06-20", startTime: "10:00", endTime: "12:00", capacity: 2 },
      { op: "create_shift", roleName: "Bar", label: "x", date: "2027-06-11", startTime: "10:00", endTime: "12:00", capacity: 2, minVolunteers: 3 },
      { op: "create_shift", roleName: "Bar", label: "x", date: "2027-06-11", startTime: "10:00", endTime: "10:00", capacity: 2 },
    ], NOW)
    expect(r2.ok).toBe(false)
    if (!r2.ok) expect(r2.problems.map((p) => p.index)).toEqual([0, 1, 2])
  })

  it("never finds a shift, a sector or an event of another event or organisation", async () => {
    const db = fakeDb({ shifts: [shift({ eventId: "ev-other" })], sectors: [] })
    const r = await checkProposal(db, "org-a", "ev-1", [{ op: "update_shift", shiftId: "sh-1", set: { capacity: 5 } }, { op: "rename_sector", sectorId: "sec-x", name: "Bar" }], NOW)
    expect(r).toEqual({ ok: false, problems: [{ index: 0, message: expect.stringContaining("Créneau introuvable") }, { index: 1, message: expect.stringContaining("Secteur introuvable") }] })
    expect(await checkProposal(db, "org-b", "ev-1", [{ op: "update_shift", shiftId: "sh-1", set: { capacity: 5 } }], NOW)).toEqual({ ok: false, problems: [{ index: null, message: "Événement introuvable dans votre organisation." }] })
  })

  it("refuses an anonymised or finished event, in the organisation's time zone", async () => {
    const ops = [{ op: "update_shift", shiftId: "sh-1", set: { capacity: 5 } }]
    expect((await checkProposal(fakeDb({ event: { personalDataAnonymizedAt: NOW } }), "org-a", "ev-1", ops, NOW)).ok).toBe(false)
    // Ended on the 12th: still open on the 12th in Zurich, refused on the 13th.
    expect((await checkProposal(fakeDb({ shifts: [shift()] }), "org-a", "ev-1", ops, new Date("2027-06-12T21:30:00Z"))).ok).toBe(true)
    expect(await checkProposal(fakeDb({ shifts: [shift()] }), "org-a", "ev-1", ops, new Date("2027-06-12T22:30:00Z"))).toEqual({ ok: false, problems: [{ index: null, message: "Cet événement est terminé : il ne peut plus changer." }] })
  })

  it("refuses unknown fields, a cancellation, two edits of one shift, bad local keys and duplicate sector names", async () => {
    const db = fakeDb({ shifts: [shift()], sectors: [{ id: "sec-1", name: "Cuisine", archivedAt: null }] })
    expect((await checkProposal(db, "org-a", "ev-1", [{ op: "update_shift", shiftId: "sh-1", set: { status: "cancelled" } }], NOW)).ok).toBe(false)
    expect((await checkProposal(db, "org-a", "ev-1", [{ op: "delete_shift", shiftId: "sh-1" }], NOW)).ok).toBe(false)
    const r = await checkProposal(db, "org-a", "ev-1", [
      { op: "update_shift", shiftId: "sh-1", set: { capacity: 5 } },
      { op: "update_shift", shiftId: "sh-1", set: { label: "x" } },
      { op: "create_shift", roleName: "Bar", label: "x", date: "2027-06-11", startTime: "10:00", endTime: "12:00", capacity: 2, sectorRef: "later" },
      { op: "create_sector", ref: "later", name: "cuisine" },
    ], NOW)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.problems.map((p) => p.index)).toEqual([1, 2, 3])
  })

  it("keeps a poste in its sector: a new shift of an existing poste cannot name another sector", async () => {
    const db = fakeDb({ shifts: [shift({ sectorId: "sec-1" })], sectors: [{ id: "sec-1", name: "Bar", archivedAt: null }, { id: "sec-2", name: "Cuisine", archivedAt: null }] })
    const base = { op: "create_shift", roleName: "buvette", label: "x", date: "2027-06-11", startTime: "10:00", endTime: "12:00", capacity: 2 }
    expect((await checkProposal(db, "org-a", "ev-1", [{ ...base, sectorId: "sec-2" }], NOW)).ok).toBe(false)
    const same = await checkProposal(db, "org-a", "ev-1", [{ ...base, sectorId: "sec-1" }], NOW)
    expect(same.ok).toBe(true)
    if (same.ok) expect(same.baseline.postes.buvette).toEqual({ sectorId: "sec-1", exists: true })
  })

  it("refuses a new sector while the event cannot have sectors, and more than 100 operations", async () => {
    const db = fakeDb({ event: { sectorsAdoptedAt: null, sectorsEnabled: false } })
    expect((await checkProposal(db, "org-a", "ev-1", [{ op: "create_sector", ref: "a", name: "Bar" }], NOW)).ok).toBe(false)
    const many = Array.from({ length: 101 }, () => ({ op: "create_sector", ref: "a", name: "Bar" }))
    expect((await checkProposal(fakeDb(), "org-a", "ev-1", many, NOW)).ok).toBe(false)
  })
})

describe("digest and baseline", () => {
  it("gives the same text whatever the key order, so a revision is detected and an equal state is equal", () => {
    expect(stableStringify({ b: 1, a: [{ d: 2, c: null }] })).toBe(stableStringify({ a: [{ c: null, d: 2 }], b: 1 }))
    const ops = [{ op: "update_shift" as const, shiftId: "sh-1", set: { capacity: 5 } }]
    expect(operationsDigest(ops)).toMatch(/^[0-9a-f]{64}$/)
    expect(operationsDigest(ops)).not.toBe(operationsDigest([{ op: "update_shift", shiftId: "sh-1", set: { capacity: 6 } }]))
    expect(sameBaseline({ shifts: { a: { committed: 1 } } }, { shifts: { a: { committed: 2 } } })).toBe(false)
  })

  it("reads today in the given time zone", () => {
    expect(civilToday(new Date("2027-06-12T22:30:00Z"), "Europe/Zurich")).toBe("2027-06-13")
    expect(civilToday(new Date("2027-06-12T22:30:00Z"), "UTC")).toBe("2027-06-12")
  })
})

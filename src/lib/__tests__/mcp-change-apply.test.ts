// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Applying event changes an MCP assistant proposed (#1742, lot 5a): consumed with the reviewed
 * revision and digest, locked, checked again, applied through the shared editors, all or nothing.
 */

const m = vi.hoisted(() => ({
  check: vi.fn(),
  lockEvent: vi.fn(async () => ({ id: "ev-1" })),
  lockShifts: vi.fn(async () => undefined),
  createSector: vi.fn(async () => ({ ok: true, value: { sector: { id: "sec-new", name: "Bar" }, adopted: false } })),
  updateSector: vi.fn(async () => ({ ok: true, value: { sector: { id: "sec-1" }, change: { kind: "renamed", from: "A", to: "B" } } })),
  createShift: vi.fn(async () => ({ ok: true, shift: { id: "sh-new" }, sectorName: "Bar" })),
  updateProblem: vi.fn(async () => null),
  updateShift: vi.fn(async () => ({ after: {}, payloads: [{ kind: "shift_modified" }], changes: { capacity: { from: 4, to: 5 } } })),
  enqueue: vi.fn(async (p: unknown[]) => p.map((_, i) => `out-${i}`)),
  deliver: vi.fn(),
  log: vi.fn(async () => "log"),
}))

vi.mock("@/lib/mcp-change-proposals", async (orig) => ({ ...(await orig<typeof import("@/lib/mcp-change-proposals")>()), checkProposal: m.check }))
vi.mock("@/lib/sector-adoption", () => ({ lockEventSectors: m.lockEvent, createSectorInTx: m.createSector, updateSectorInTx: m.updateSector }))
vi.mock("@/lib/registration-capacity", () => ({ lockShifts: m.lockShifts, isUniqueViolation: (e: unknown) => (e as { code?: string })?.code === "P2002" }))
vi.mock("@/lib/shift-create", async (orig) => ({ ...(await orig<typeof import("@/lib/shift-create")>()), createShiftRecord: m.createShift }))
vi.mock("@/lib/shift-update", () => ({ SHIFT_BEFORE_UPDATE_INCLUDE: {}, shiftUpdateProblem: m.updateProblem, updateShiftInTx: m.updateShift }))
vi.mock("@/lib/notifications/outbox", () => ({ enqueueNotifications: m.enqueue, deliverAfterResponse: m.deliver }))
vi.mock("@/lib/event-log", () => ({ logEvent: m.log }))

import { applyProposal, PROPOSAL_GONE, PROPOSAL_MOVED, ProposalApplyError, rejectProposal } from "@/lib/mcp-change-apply"

const OPS = [
  { op: "create_sector", ref: "bar", name: "Bar" },
  { op: "create_shift", roleName: "Bar", label: "Nuit", date: "2027-06-11", startTime: "22:00", endTime: "04:00", capacity: 2, sectorRef: "bar" },
  { op: "update_shift", shiftId: "sh-1", set: { capacity: 5 } },
]
const BASELINE = { shifts: { "sh-1": { fields: { capacity: 4 }, status: "open", committed: 3 } }, sectors: {}, postes: {}, sectorsAdopted: true }

function fakeDb(row: Record<string, unknown> | null = { id: "p-1", operations: OPS, baseline: BASELINE, clientName: "Claude" }, deleted = 1) {
  const tx = {
    mcpChangeProposal: { findFirst: vi.fn(async () => row), deleteMany: vi.fn(async () => ({ count: row ? deleted : 0 })) },
    shift: { findFirst: vi.fn(async () => ({ id: "sh-1", eventId: "ev-1" })) },
  }
  return { tx, db: { $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)), mcpChangeProposal: tx.mcpChangeProposal } }
}

const INPUT = { organizationId: "org-a", eventId: "ev-1", proposalId: "p-1", revision: 2, digest: "a".repeat(64), notify: true, actor: { type: "admin" as const, id: "u-1" }, now: new Date("2027-06-01T10:00:00Z") }

beforeEach(() => {
  vi.clearAllMocks()
  m.check.mockResolvedValue({ ok: true, operations: OPS, baseline: BASELINE, preview: {} })
})

describe("applyProposal", () => {
  it("consumes the reviewed revision, locks the event then the edited shifts, applies in order, enqueues in the transaction, logs and delivers after", async () => {
    const { db, tx } = fakeDb()
    const result = await applyProposal(db, INPUT)
    expect(result).toEqual({ created: 1, edited: 1, sectors: 1, notified: 1 })
    const where = { id: "p-1", organizationId: "org-a", eventId: "ev-1", revision: 2, digest: "a".repeat(64), expiresAt: { gt: INPUT.now } }
    expect(tx.mcpChangeProposal.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where }))
    expect(tx.mcpChangeProposal.deleteMany).toHaveBeenCalledWith({ where })
    expect(m.lockEvent).toHaveBeenCalledWith(tx, "ev-1", "org-a")
    expect(m.lockShifts).toHaveBeenCalledWith(tx, ["sh-1"])
    // The new shift lands in the sector created just before it.
    expect(m.createShift).toHaveBeenCalledWith(tx, "org-a", expect.objectContaining({ eventId: "ev-1", sectorId: "sec-new", roleName: "Bar", startTime: "22:00", endTime: "04:00" }))
    expect(m.updateShift).toHaveBeenCalledWith(tx, { id: "sh-1", eventId: "ev-1" }, { capacity: 5 }, { actor: INPUT.actor, notify: true })
    expect(m.enqueue).toHaveBeenCalledWith([{ kind: "shift_modified" }], tx, { organizationId: "org-a" })
    expect(m.log.mock.calls.map((c) => (c as unknown as [{ action: string }])[0].action)).toEqual(["sector.created", "shift.created", "shift.updated", "proposal.applied"])
    expect(m.deliver).toHaveBeenCalledWith(["out-0"])
  })

  it("refuses a proposal already applied, rejected, revised or expired: nothing is written", async () => {
    const { db } = fakeDb(null)
    await expect(applyProposal(db, INPUT)).rejects.toMatchObject({ status: 409, message: PROPOSAL_GONE })
    expect(m.createShift).not.toHaveBeenCalled()
    expect(m.lockEvent).not.toHaveBeenCalled()
  })

  it("undoes everything when the event moved since the review: starting state or checks", async () => {
    m.check.mockResolvedValueOnce({ ok: true, operations: OPS, baseline: { ...BASELINE, shifts: { "sh-1": { ...BASELINE.shifts["sh-1"], committed: 4 } } }, preview: {} })
    await expect(applyProposal(fakeDb().db, INPUT)).rejects.toMatchObject({ status: 409, message: PROPOSAL_MOVED })
    m.check.mockResolvedValueOnce({ ok: false, problems: [{ index: 2, message: "4 personnes tiennent déjà ce créneau" }] })
    await expect(applyProposal(fakeDb().db, INPUT)).rejects.toMatchObject({ status: 409, details: ["4 personnes tiennent déjà ce créneau"] })
    expect(m.createSector).not.toHaveBeenCalled()
    expect(m.enqueue).not.toHaveBeenCalled()
    expect(m.log).not.toHaveBeenCalled()
  })

  it("throws on any refusal of the shared editors, so the transaction (and the consumption) rolls back", async () => {
    m.createShift.mockResolvedValueOnce({ ok: false, status: 409, error: "Le poste existe déjà dans un autre secteur." } as never)
    await expect(applyProposal(fakeDb().db, INPUT)).rejects.toBeInstanceOf(ProposalApplyError)
    expect(m.enqueue).not.toHaveBeenCalled()
    expect(m.deliver).not.toHaveBeenCalled()
  })

  it("maps a sector name written twice at once to a 409", async () => {
    m.createSector.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }) as never)
    await expect(applyProposal(fakeDb().db, INPUT)).rejects.toMatchObject({ status: 409 })
  })

  it("passes the organiser's choice not to notify", async () => {
    await applyProposal(fakeDb().db, { ...INPUT, notify: false })
    expect(m.updateShift).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.objectContaining({ notify: false }))
  })
})

describe("rejectProposal", () => {
  it("deletes within the organisation and event, logs it, and says when it is gone", async () => {
    const { db } = fakeDb()
    expect(await rejectProposal(db, { organizationId: "org-a", eventId: "ev-1", proposalId: "p-1", actor: INPUT.actor })).toBe(true)
    expect(db.mcpChangeProposal.deleteMany).toHaveBeenCalledWith({ where: { id: "p-1", eventId: "ev-1", organizationId: "org-a" } })
    expect(m.log).toHaveBeenCalledWith(expect.objectContaining({ action: "proposal.rejected" }))
    expect(await rejectProposal(fakeDb(null).db, { organizationId: "org-a", eventId: "ev-1", proposalId: "p-1", actor: INPUT.actor })).toBe(false)
  })
})

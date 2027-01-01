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
  createEvent: vi.fn(async () => ({ ok: true, event: { id: "ev-new", slug: "fete", title: "Fête" } })),
}))

vi.mock("@/lib/mcp-change-proposals", async (orig) => ({ ...(await orig<typeof import("@/lib/mcp-change-proposals")>()), checkProposal: m.check }))
vi.mock("@/lib/sector-adoption", () => ({ lockEventSectors: m.lockEvent, createSectorInTx: m.createSector, updateSectorInTx: m.updateSector }))
vi.mock("@/lib/registration-capacity", () => ({ lockShifts: m.lockShifts, isUniqueViolation: (e: unknown) => (e as { code?: string })?.code === "P2002" }))
vi.mock("@/lib/shift-create", async (orig) => ({ ...(await orig<typeof import("@/lib/shift-create")>()), createShiftRecord: m.createShift }))
vi.mock("@/lib/shift-update", () => ({ SHIFT_BEFORE_UPDATE_INCLUDE: {}, shiftUpdateProblem: m.updateProblem, updateShiftInTx: m.updateShift }))
vi.mock("@/lib/notifications/outbox", () => ({ enqueueNotifications: m.enqueue, deliverAfterResponse: m.deliver }))
vi.mock("@/lib/event-log", () => ({ logEvent: m.log }))
vi.mock("@/lib/event-create", () => ({ createEventRecord: m.createEvent }))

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
    organization: { findUnique: vi.fn(async () => ({ timeZone: "Europe/Zurich" })) },
    eventQuestion: {
      count: vi.fn(async () => 2),
      findFirst: vi.fn(async ({ where }: { where: { id: string } }) => (where.id === "q-1" ? { id: "q-1", label: "Votre taille", type: "single", options: ["S", "M"] } : null)),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: `q-new-${data.position}`, label: data.label, type: data.type, options: data.options, roleName: data.roleName ?? null, showIfValues: data.showIfValues, displayScope: data.displayScope ?? "event", displayRoleNames: data.displayRoleNames ?? [] })),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
    },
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
    expect(result).toEqual({ eventId: "ev-1", eventCreated: false, created: 1, edited: 1, sectors: 1, questions: 0, notified: 1 })
    expect(m.createEvent).not.toHaveBeenCalled()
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
    await expect(applyProposal(db, INPUT)).rejects.toMatchObject({ status: 409, message: PROPOSAL_GONE() })
    expect(m.createShift).not.toHaveBeenCalled()
    expect(m.lockEvent).not.toHaveBeenCalled()
  })

  it("undoes everything when the event moved since the review: starting state or checks", async () => {
    m.check.mockResolvedValueOnce({ ok: true, operations: OPS, baseline: { ...BASELINE, shifts: { "sh-1": { ...BASELINE.shifts["sh-1"], committed: 4 } } }, preview: {} })
    await expect(applyProposal(fakeDb().db, INPUT)).rejects.toMatchObject({ status: 409, message: PROPOSAL_MOVED() })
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

describe("applyProposal, sign-up questions (lot 5c)", () => {
  const Q_OPS = [
    { op: "create_question", ref: "benevole", label: " Déjà bénévole ? ", type: "yesno", required: true },
    { op: "create_question", label: "Où ?", type: "text", parentRef: "benevole", showIfValues: ["Oui", "Peut-être"] },
    { op: "create_question", label: "Combien ?", type: "number", parentId: "q-1", showIfValues: ["M"], displayScope: "roles", displayRoleNames: ["Bar"] },
  ]
  const Q_BASELINE = { shifts: {}, sectors: {}, postes: {}, sectorsAdopted: true, questions: ["q-1", "q-2"] }

  it("appends the questions after the event's, links follow-ups to their parent (created here or existing), puts them in form order and logs each", async () => {
    m.check.mockResolvedValueOnce({ ok: true, operations: Q_OPS, baseline: Q_BASELINE, preview: {} })
    const { db, tx } = fakeDb({ id: "p-1", operations: Q_OPS, baseline: Q_BASELINE, clientName: "Claude" })
    const result = await applyProposal(db, INPUT)
    expect(result.questions).toBe(3)
    const created = tx.eventQuestion.create.mock.calls.map((c) => (c as unknown as [{ data: Record<string, unknown> }])[0].data)
    expect(created[0]).toMatchObject({ eventId: "ev-1", position: 2, label: "Déjà bénévole ?", type: "yesno", required: true, parentId: null, showIfValues: [] })
    // The follow-up's values are kept only when they are answers of its parent.
    expect(created[1]).toMatchObject({ position: 3, parentId: "q-new-2", showIfValues: ["Oui"] })
    // A follow-up has no scope of its own; its parent is looked up in this event only.
    expect(created[2]).toMatchObject({ position: 4, parentId: "q-1", showIfValues: ["M"], displayScope: "event", displayRoleNames: [], minValue: 0, maxValue: null })
    expect(tx.eventQuestion.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "q-1", eventId: "ev-1", archivedAt: null } }))
    expect(tx.eventQuestion.findMany).toHaveBeenCalled()
    const logged = m.log.mock.calls.map((c) => (c as unknown as [{ action: string; changes?: Record<string, unknown> }])[0])
    expect(logged.filter((l) => l.action === "question.created")).toHaveLength(3)
    expect(logged[1].changes?.condition).toEqual({ from: null, to: "Si « Oui » à « Déjà bénévole ? »" })
  })

  it("undoes everything when the event's questions changed since the review", async () => {
    m.check.mockResolvedValueOnce({ ok: true, operations: Q_OPS, baseline: { ...Q_BASELINE, questions: ["q-1", "q-2", "q-3"] }, preview: {} })
    const { db, tx } = fakeDb({ id: "p-1", operations: Q_OPS, baseline: Q_BASELINE, clientName: "Claude" })
    await expect(applyProposal(db, INPUT)).rejects.toMatchObject({ status: 409, message: PROPOSAL_MOVED() })
    expect(tx.eventQuestion.create).not.toHaveBeenCalled()
  })
})

describe("applyProposal, a new event (lot 5b)", () => {
  const NEW_OPS = [
    { op: "create_event", title: " Fête du village ", startDate: "2027-07-03", endDate: "2027-07-04", location: "Place", registrationOpensAt: "2027-06-15T18:00", cancelDeadlineDays: 2 },
    { op: "create_sector", ref: "bar", name: "Bar" },
    { op: "create_shift", roleName: "Bar", label: "Soir", date: "2027-07-03", startTime: "18:00", endTime: "23:00", capacity: 4, sectorRef: "bar" },
  ]
  const NEW_BASELINE = { shifts: {}, sectors: {}, postes: {}, sectorsAdopted: false, newEvent: { sectorsEnabled: true } }
  const NEW_INPUT = { ...INPUT, eventId: null }

  it("consumes the proposal with no event, creates the event as a draft first, then its sectors and shifts in it, logged on the new event", async () => {
    m.check.mockResolvedValueOnce({ ok: true, operations: NEW_OPS, baseline: NEW_BASELINE, preview: {} })
    const { db, tx } = fakeDb({ id: "p-1", operations: NEW_OPS, baseline: NEW_BASELINE, clientName: "Claude" })
    const result = await applyProposal(db, NEW_INPUT)
    expect(result).toEqual({ eventId: "ev-new", eventCreated: true, created: 1, edited: 0, sectors: 1, questions: 0, notified: 0 })
    expect(tx.mcpChangeProposal.deleteMany).toHaveBeenCalledWith({ where: expect.objectContaining({ id: "p-1", organizationId: "org-a", eventId: null }) })
    // Nothing exists yet to lock.
    expect(m.lockEvent).not.toHaveBeenCalled()
    expect(m.check).toHaveBeenCalledWith(tx, "org-a", null, NEW_OPS, NEW_INPUT.now)
    // Title trimmed; the sign-up opening converted from Zurich local time (summer, UTC+2).
    expect(m.createEvent).toHaveBeenCalledWith(tx, "org-a", expect.objectContaining({ title: "Fête du village", startDate: "2027-07-03", endDate: "2027-07-04", location: "Place", cancelDeadlineDays: 2, registrationOpensAt: new Date("2027-06-15T16:00:00Z"), registrationClosesAt: null }))
    expect((m.createEvent.mock.calls[0] as unknown as [unknown, unknown, Record<string, unknown>])[2]).not.toHaveProperty("op")
    expect(m.createSector).toHaveBeenCalledWith(tx, "org-a", "ev-new", "Bar")
    expect(m.createShift).toHaveBeenCalledWith(tx, "org-a", expect.objectContaining({ eventId: "ev-new", sectorId: "sec-new" }))
    const logged = m.log.mock.calls.map((c) => (c as unknown as [{ action: string; eventId: string }])[0])
    expect(logged.map((l) => l.action)).toEqual(["event.created", "sector.created", "shift.created", "proposal.applied"])
    expect(logged.every((l) => l.eventId === "ev-new")).toBe(true)
  })

  it("rolls back when the event cannot be created (a reserved title): nothing else is written", async () => {
    m.check.mockResolvedValueOnce({ ok: true, operations: NEW_OPS, baseline: NEW_BASELINE, preview: {} })
    m.createEvent.mockResolvedValueOnce({ ok: false, error: "Ce titre donne une adresse réservée." } as never)
    const { db } = fakeDb({ id: "p-1", operations: NEW_OPS, baseline: NEW_BASELINE, clientName: "Claude" })
    await expect(applyProposal(db, NEW_INPUT)).rejects.toMatchObject({ status: 409, message: "Ce titre donne une adresse réservée." })
    expect(m.createSector).not.toHaveBeenCalled()
    expect(m.log).not.toHaveBeenCalled()
  })

  it("refuses when the organisation's default for sectors changed since the review", async () => {
    m.check.mockResolvedValueOnce({ ok: true, operations: NEW_OPS, baseline: { ...NEW_BASELINE, newEvent: { sectorsEnabled: false } }, preview: {} })
    const { db } = fakeDb({ id: "p-1", operations: NEW_OPS, baseline: NEW_BASELINE, clientName: "Claude" })
    await expect(applyProposal(db, NEW_INPUT)).rejects.toMatchObject({ status: 409, message: PROPOSAL_MOVED() })
    expect(m.createEvent).not.toHaveBeenCalled()
  })
})

describe("rejectProposal", () => {
  it("deletes a proposed new event within the organisation, with no journal to write", async () => {
    const { db } = fakeDb()
    expect(await rejectProposal(db, { organizationId: "org-a", eventId: null, proposalId: "p-1", actor: INPUT.actor })).toBe(true)
    expect(db.mcpChangeProposal.deleteMany).toHaveBeenCalledWith({ where: { id: "p-1", eventId: null, organizationId: "org-a" } })
    expect(m.log).not.toHaveBeenCalled()
  })

  it("deletes within the organisation and event, logs it, and says when it is gone", async () => {
    const { db } = fakeDb()
    expect(await rejectProposal(db, { organizationId: "org-a", eventId: "ev-1", proposalId: "p-1", actor: INPUT.actor })).toBe(true)
    expect(db.mcpChangeProposal.deleteMany).toHaveBeenCalledWith({ where: { id: "p-1", eventId: "ev-1", organizationId: "org-a" } })
    expect(m.log).toHaveBeenCalledWith(expect.objectContaining({ action: "proposal.rejected" }))
    expect(await rejectProposal(fakeDb(null).db, { organizationId: "org-a", eventId: "ev-1", proposalId: "p-1", actor: INPUT.actor })).toBe(false)
  })
})

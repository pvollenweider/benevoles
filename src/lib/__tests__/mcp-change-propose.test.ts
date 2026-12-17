// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Storing and revising event changes an MCP assistant proposes (#1742, lot 5a): the hourly limit
 * of the grant (fails closed), the pending cap per organisation under a lock, the revision of one's
 * own pending proposal only. The checks themselves are tested in mcp-change-proposals.test.ts.
 */

type Row = { id: string; organizationId: string; eventId: string; grantId: string | null; expiresAt: Date; revision: number; digest: string; operations: unknown }
const state = vi.hoisted(() => ({ rows: [] as Row[], limitOk: true, check: { ok: true } as Record<string, unknown>, locks: [] as string[], logs: [] as unknown[] }))

vi.mock("@/lib/rate-limit", async (orig) => ({ ...(await orig<typeof import("@/lib/rate-limit")>()), rateLimit: vi.fn(async () => ({ ok: state.limitOk, retryAfter: 0 })) }))
vi.mock("@/lib/event-log", () => ({ logEvent: vi.fn(async (e: unknown) => { state.logs.push(e); return "log" }) }))
vi.mock("@/lib/prisma-org", () => ({ getOrgClient: () => ({ event: { findFirst: async () => ({ title: "Tournoi de foot junior" }) } }) }))
vi.mock("@/lib/mcp-change-proposals", async (orig) => ({ ...(await orig<typeof import("@/lib/mcp-change-proposals")>()), checkProposal: vi.fn(async () => state.check) }))
vi.mock("@/lib/prisma", () => {
  type Where = { id?: string; organizationId: string; grantId: string; eventId?: string | null; expiresAt: { gt: Date } }
  const own = (where: Where) => state.rows.filter((r) => (where.id === undefined || r.id === where.id) && r.organizationId === where.organizationId && r.grantId === where.grantId && (where.eventId === undefined || r.eventId === where.eventId) && r.expiresAt > where.expiresAt.gt)
  const shape = (r: Row) => ({ ...r, createdAt: new Date("2027-05-31T10:00:00Z"), preview: { shiftsEdited: 1 }, event: r.eventId ? { title: "Tournoi de foot junior" } : null })
  const mcpChangeProposal = {
    findMany: async ({ where }: { where: Where }) => own(where).map(shape),
    findFirst: async ({ where }: { where: Where }) => { const r = own(where)[0]; return r ? shape(r) : null },
    count: async ({ where }: { where: { organizationId: string; expiresAt: { gt: Date } } }) => state.rows.filter((r) => r.organizationId === where.organizationId && r.expiresAt > where.expiresAt.gt).length,
    create: async ({ data }: { data: Omit<Row, "id" | "revision"> }) => { const r = { ...data, id: `p${state.rows.length + 1}`, revision: 1 }; state.rows.push(r); return { id: r.id, revision: 1 } },
    updateManyAndReturn: async ({ where, data }: { where: Partial<Row> & { expiresAt: { gt: Date } }; data: { digest: string; operations: unknown } }) => {
      const hit = state.rows.filter((r) => r.id === where.id && r.organizationId === where.organizationId && r.eventId === where.eventId && r.grantId === where.grantId && r.expiresAt > where.expiresAt.gt)
      for (const r of hit) Object.assign(r, { digest: data.digest, operations: data.operations, revision: r.revision + 1 })
      return hit.map((r) => ({ id: r.id, revision: r.revision }))
    },
  }
  const tx = { mcpChangeProposal, $executeRaw: async (_s: TemplateStringsArray, key: string) => { state.locks.push(key); return 1 } }
  return { prisma: { mcpChangeProposal, mcpGrant: { findUnique: async () => ({ clientName: "Claude" }) }, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } }
})

const { proposeEventChanges, listOwnProposals, getOwnProposal } = await import("../mcp-change-propose")
const { MCP_LIMITS, MCP_PROPOSAL_ROUTE } = await import("../mcp-rate-limits")
const { FAIL_CLOSED_ROUTES } = await import("../rate-limit")

const AUTH = { grantId: "g1", organizationId: "org-a", adminUserId: "u1", clientId: "claude" }
const NOW = new Date("2027-06-01T10:00:00Z")
const OPS = [{ op: "update_shift" as const, shiftId: "sh-1", set: { capacity: 5 } }]
const PREVIEW = { sectorsCreated: 0, sectorsRenamed: 0, shiftsCreated: 0, shiftsEdited: 1, rescheduledWithPeople: [] }

beforeEach(() => {
  state.rows = []
  state.limitOk = true
  state.check = { ok: true, operations: OPS, baseline: { shifts: {}, sectors: {}, postes: {}, sectorsAdopted: false }, preview: PREVIEW }
  state.locks = []
  state.logs = []
})

describe("proposeEventChanges", () => {
  it("stores a proposal under the organisation's lock, with its digest and a 30-day expiry, and logs it", async () => {
    const r = await proposeEventChanges(AUTH, { eventId: "ev-1", operations: OPS }, NOW)
    expect(r).toMatchObject({ applied: false, proposalId: "p1", revision: 1, eventTitle: "Tournoi de foot junior", preview: PREVIEW })
    expect(state.rows[0]).toMatchObject({ organizationId: "org-a", eventId: "ev-1", grantId: "g1", digest: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(state.rows[0].expiresAt.getTime() - NOW.getTime()).toBe(30 * 24 * 3600 * 1000)
    expect(state.locks).toEqual(["mcp_proposal:org-a"])
    expect(state.logs).toEqual([expect.objectContaining({ action: "proposal.prepared", entityType: "McpChangeProposal", actor: { type: "admin", id: "u1" } })])
  })

  it("returns the problems and stores nothing when the operations do not hold", async () => {
    state.check = { ok: false, problems: [{ index: 0, message: "Créneau introuvable" }] }
    expect(await proposeEventChanges(AUTH, { eventId: "ev-1", operations: OPS }, NOW)).toEqual({ applied: false, problems: [{ index: 0, message: "Créneau introuvable" }] })
    expect(state.rows).toHaveLength(0)
  })

  it("revises only its own pending proposal: the revision goes up, another grant's or an expired one is not found", async () => {
    await proposeEventChanges(AUTH, { eventId: "ev-1", operations: OPS }, NOW)
    const first = state.rows[0].digest
    state.check = { ...state.check, operations: [{ op: "update_shift", shiftId: "sh-1", set: { capacity: 6 } }] }
    const r = await proposeEventChanges(AUTH, { eventId: "ev-1", operations: [], proposalId: "p1" }, NOW)
    expect(r).toMatchObject({ proposalId: "p1", revision: 2 })
    expect(state.rows[0].digest).not.toBe(first)
    await expect(proposeEventChanges({ ...AUTH, grantId: "g2" }, { eventId: "ev-1", operations: [], proposalId: "p1" }, NOW)).rejects.toThrow("Proposition introuvable")
    await expect(proposeEventChanges(AUTH, { eventId: "ev-1", operations: [], proposalId: "p1" }, new Date(NOW.getTime() + 31 * 24 * 3600 * 1000))).rejects.toThrow("Proposition introuvable")
  })

  it("refuses past the hourly limit of the grant, a route that fails closed, and past the pending cap", async () => {
    expect(FAIL_CLOSED_ROUTES.has(MCP_PROPOSAL_ROUTE)).toBe(true)
    state.limitOk = false
    await expect(proposeEventChanges(AUTH, { eventId: "ev-1", operations: OPS }, NOW)).rejects.toThrow(`${MCP_LIMITS.proposalsPerGrantPerHour} par heure`)
    state.limitOk = true
    state.rows = Array.from({ length: MCP_LIMITS.proposalsPendingPerOrganisation }, (_, i) => ({ id: `x${i}`, organizationId: "org-a", eventId: "ev-1", grantId: "g9", expiresAt: new Date(NOW.getTime() + 1000), revision: 1, digest: "", operations: [] }))
    await expect(proposeEventChanges(AUTH, { eventId: "ev-1", operations: OPS }, NOW)).rejects.toThrow("attendent une relecture")
  })
})

describe("reading back this assistant's pending proposals (staging trial, 17 December 2026)", () => {
  it("lists and reads only the grant's own pending proposals, never another grant's, another organisation's or an expired one", async () => {
    await proposeEventChanges(AUTH, { eventId: "ev-1", operations: OPS }, NOW)
    await proposeEventChanges({ ...AUTH, grantId: "g2" }, { eventId: "ev-1", operations: OPS }, NOW)
    await proposeEventChanges({ ...AUTH, organizationId: "org-b" }, { eventId: "ev-1", operations: OPS }, NOW)
    const [mine, other, otherOrg] = state.rows.map((r) => r.id)

    const listed = await listOwnProposals(AUTH, {}, NOW)
    expect(listed.map((p) => p.proposalId)).toEqual([mine])
    expect(listed[0]).toMatchObject({ eventId: "ev-1", eventTitle: "Tournoi de foot junior", revision: 1 })

    expect(await getOwnProposal(AUTH, mine, NOW)).toMatchObject({ proposalId: mine, operations: OPS })
    await expect(getOwnProposal(AUTH, other, NOW)).rejects.toThrow("Proposition introuvable")
    await expect(getOwnProposal(AUTH, otherOrg, NOW)).rejects.toThrow("Proposition introuvable")
    const later = new Date(NOW.getTime() + 31 * 24 * 3600 * 1000)
    expect(await listOwnProposals(AUTH, {}, later)).toEqual([])
  })

  it("narrows to one event", async () => {
    await proposeEventChanges(AUTH, { eventId: "ev-1", operations: OPS }, NOW)
    expect(await listOwnProposals(AUTH, { eventId: "ev-2" }, NOW)).toEqual([])
    expect(await listOwnProposals(AUTH, { eventId: "ev-1" }, NOW)).toHaveLength(1)
  })
})

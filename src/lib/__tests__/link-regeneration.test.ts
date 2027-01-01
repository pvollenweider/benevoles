import { describe, it, expect, vi, beforeEach } from "vitest"
// Swap requests (#1174) end through their own module, tested on Postgres (src/__integration__/shift-swaps.int.test.ts).
vi.mock("@/lib/shift-swap-server", () => ({ endSwapsIn: vi.fn(), endSwapsAfter: vi.fn() }))
import { hashToken } from "../token-hash"

// #542: bulk invalidation of volunteer-facing links after a leak. generateToken is mocked to a
// predictable, strictly increasing sequence so we can assert every row gets a distinct new token
// and that the resulting hash differs from the row's original hash (the old link must stop
// resolving: `registrationToken.where(oldToken)` / `linkToken.where(oldToken)` would no longer
// match the row). token-vault itself is NOT mocked: sealing runs for real (no
// TOKEN_ENCRYPTION_KEY in the test env, so tokens land in the legacy column — irrelevant here).

const tokenMock = vi.hoisted(() => ({ n: 0 }))
vi.mock("../utils", async (original) => ({ ...(await original<typeof import("../utils")>()), generateToken: () => `new-token-${++tokenMock.n}` }))

const sendNotificationMock = vi.hoisted(() => vi.fn())
vi.mock("../notifications", () => ({ sendNotification: sendNotificationMock }))

const sendMemberInviteMock = vi.hoisted(() => vi.fn())
vi.mock("../notification-helpers", () => ({ sendMemberInvite: sendMemberInviteMock }))

import { countLinksInScope, regenerateLinks, type LinkRegenerationDb } from "../link-regeneration"
import { registrationToken, linkToken } from "../token-vault"

beforeEach(() => {
  tokenMock.n = 0
  sendNotificationMock.mockReset().mockResolvedValue({ ok: true })
  sendMemberInviteMock.mockReset().mockResolvedValue({ ok: true })
})

const orgA = "org-a"
const orgB = "org-b"

function regRow(overrides: Partial<{
  id: string; volunteerId: string; eventId: string; status: string
  editTokenHash: string; volunteer: { firstName: string; lastName: string; email: string | null }
  event: { title: string; organizationId: string; kind: string; organization: { slug: string } }
}> = {}) {
  return {
    id: "reg-1",
    volunteerId: "vol-1",
    eventId: "evt-1",
    status: "active",
    editTokenHash: hashToken("old-reg-token"),
    volunteer: { firstName: "Alice", lastName: "A", email: "alice@x.ch" },
    event: { title: "Fête", organizationId: orgA, kind: "benevolat", organization: { slug: "orga" } },
    ...overrides,
  }
}

function leaderRow(overrides: Partial<{ id: string; roleName: string; name: string; email: string; tokenHash: string; event: { title: string; organizationId: string; kind: string; organization: { slug: string } } }> = {}) {
  return {
    id: "ldr-1",
    roleName: "Buvette",
    name: "Bob",
    email: "bob@x.ch",
    tokenHash: hashToken("old-leader-token"),
    event: { title: "Fête", organizationId: orgA, kind: "benevolat", organization: { slug: "orga" } },
    ...overrides,
  }
}

function inviteRow(overrides: Partial<{
  id: string; volunteerId: string; tokenHash: string
  volunteer: { firstName: string; email: string | null; active: boolean }
  event: { title: string; slug: string; startDate: Date; location: string | null; organizationId: string; kind: string; organization: { name: string; slug: string; registrantWord: string } }
}> = {}) {
  return {
    id: "inv-1",
    volunteerId: "vol-1",
    tokenHash: hashToken("old-invite-token"),
    volunteer: { firstName: "Cathy", email: "cathy@x.ch", active: true },
    event: { title: "Fête", slug: "fete", startDate: new Date("2026-06-01"), location: "Lausanne", organizationId: orgA, kind: "benevolat", organization: { name: "Orga", slug: "orga", registrantWord: "benevole" } },
    ...overrides,
  }
}

/** Builds a fake db that records every findMany `where` and every update's `data`. */
function availabilityRow(overrides: Partial<{ id: string; enabled: boolean; deadline: Date | null; email: string | null }> = {}) {
  return {
    id: overrides.id ?? "av-1",
    volunteerId: "vol-1",
    volunteer: { firstName: "Cathy", lastName: "Morel", email: overrides.email === undefined ? "cathy@x.ch" : overrides.email, active: true },
    event: { id: "evt-1", title: "Fête", startDate: new Date("2099-06-01"), endDate: new Date("2099-06-02"), organizationId: orgA, availabilityEnabled: overrides.enabled ?? true, availabilityDeadline: overrides.deadline ?? null, availabilityTimeZone: "Europe/Zurich", organization: { name: "Orga", slug: "orga", timeZone: null } },
  }
}

function fakeDb(rows: { registrations?: ReturnType<typeof regRow>[]; leaders?: ReturnType<typeof leaderRow>[]; invites?: ReturnType<typeof inviteRow>[]; availability?: ReturnType<typeof availabilityRow>[]; volunteers?: { id: string; orgLinkTokenHash: string | null }[] }) {
  const calls = {
    registrationWhere: [] as unknown[],
    leaderWhere: [] as unknown[],
    inviteWhere: [] as unknown[],
    registrationUpdates: [] as { id: string; data: Record<string, unknown> }[],
    leaderUpdates: [] as { id: string; data: Record<string, unknown> }[],
    inviteUpdates: [] as { id: string; data: Record<string, unknown> }[],
    availabilityWhere: [] as unknown[],
    availabilityUpdates: [] as { id: string; data: Record<string, unknown> }[],
    registrationUpdateMany: [] as unknown[],
    volunteerWhere: [] as unknown[],
    volunteerUpdateMany: [] as { where: Record<string, unknown>; data: Record<string, unknown> }[],
  }
  const db: LinkRegenerationDb = {
    registration: {
      findMany: vi.fn(async ({ where }) => { calls.registrationWhere.push(where); return rows.registrations ?? [] }),
      update: vi.fn(async ({ where, data }) => { calls.registrationUpdates.push({ id: where.id, data }); return {} }),
      updateMany: vi.fn(async (args) => { calls.registrationUpdateMany.push(args); return { count: 0 } }),
    },
    sectorLeader: {
      findMany: vi.fn(async ({ where }) => { calls.leaderWhere.push(where); return rows.leaders ?? [] }),
      update: vi.fn(async ({ where, data }) => { calls.leaderUpdates.push({ id: where.id, data }); return {} }),
    },
    memberInvite: {
      findMany: vi.fn(async ({ where }) => { calls.inviteWhere.push(where); return rows.invites ?? [] }),
      update: vi.fn(async ({ where, data }) => { calls.inviteUpdates.push({ id: where.id, data }); return {} }),
    },
    availabilityRequest: {
      findMany: vi.fn(async ({ where }) => { calls.availabilityWhere.push(where); return rows.availability ?? [] }),
      update: vi.fn(async ({ where, data }) => { calls.availabilityUpdates.push({ id: where.id, data }); return {} }),
    },
    volunteer: {
      findMany: vi.fn(async ({ where }) => { calls.volunteerWhere.push(where); return rows.volunteers ?? [] }),
      updateMany: vi.fn(async (args) => {
        calls.volunteerUpdateMany.push(args)
        return { count: (rows.volunteers ?? []).filter((v) => v.orgLinkTokenHash).length }
      }),
    },
    $transaction: (async (fn) => fn(db)) as LinkRegenerationDb["$transaction"],
  }
  return { db, calls }
}

describe("regenerateLinks — availability links (#1146)", () => {
  it("rotates only live availability links, in the organisation's scope", async () => {
    const { db, calls } = fakeDb({ availability: [availabilityRow()] })
    const result = await regenerateLinks(db, { organizationId: orgA })
    expect(calls.availabilityWhere).toEqual([{ tokenHash: { not: null }, event: { organizationId: orgA } }])
    expect(calls.availabilityUpdates.map((u) => u.id)).toEqual(["av-1"])
    expect(calls.availabilityUpdates[0].data.tokenHash).not.toBe(hashToken("anything"))
    expect(result.counts.availabilityLinks).toBe(1)
  })

  it("re-sends a new link only while the event collects, before its deadline, to an address", async () => {
    const rows = [availabilityRow({ id: "a" }), availabilityRow({ id: "b", enabled: false }), availabilityRow({ id: "c", deadline: new Date("2000-01-01") }), availabilityRow({ id: "d", email: null })]
    const { db } = fakeDb({ availability: rows })
    const result = await regenerateLinks(db, { availabilityIds: ["a", "b", "c", "d"] }, { resend: true })
    expect(result.resend?.availabilityLinks).toEqual({ sent: 1, failed: 0, skipped: 3 })
  })
})

describe("regenerateLinks — scope selection", () => {
  it("organization scope filters every model by event.organizationId (cross-tenant)", async () => {
    const { db, calls } = fakeDb({ registrations: [regRow()], leaders: [leaderRow()], invites: [inviteRow()] })
    await regenerateLinks(db, { organizationId: orgA })
    expect(calls.registrationWhere).toEqual([{ event: { organizationId: orgA } }])
    expect(calls.leaderWhere).toEqual([{ event: { organizationId: orgA } }])
    expect(calls.inviteWhere).toEqual([{ event: { organizationId: orgA } }])
    // Never queried with orgB — the where clause is org-A-only, so org-B rows are never in scope.
    expect(JSON.stringify(calls.registrationWhere)).not.toContain(orgB)
  })

  it("event scope filters by eventId", async () => {
    const { db, calls } = fakeDb({ registrations: [regRow()] })
    await regenerateLinks(db, { eventId: "evt-1" })
    expect(calls.registrationWhere).toEqual([{ eventId: "evt-1" }])
    expect(calls.leaderWhere).toEqual([{ eventId: "evt-1" }])
    expect(calls.inviteWhere).toEqual([{ eventId: "evt-1" }])
  })

  it("row-list scope only queries the models given ids for", async () => {
    const { db, calls } = fakeDb({ registrations: [regRow({ id: "reg-9" })] })
    const result = await regenerateLinks(db, { registrationIds: ["reg-9"] })
    expect(calls.registrationWhere).toEqual([{ id: { in: ["reg-9"] } }])
    expect(calls.leaderWhere).toEqual([])
    expect(calls.inviteWhere).toEqual([])
    expect(result.counts).toEqual({ registrations: 1, leaders: 0, invites: 0, availabilityLinks: 0, orgLinks: 0, replacementCalls: 0 })
  })
})

describe("regenerateLinks — replacement calls (#1927)", () => {
  it.each([
    [{ organizationId: orgA }, { event: { organizationId: orgA } }],
    [{ eventId: "evt-1" }, { eventId: "evt-1" }],
    [{ registrationIds: ["reg-1"] }, { OR: [{ eventId: "evt-1", poolMember: { volunteerId: "vol-1" } }] }],
  ])("ends the links in scope %o", async (scope, where) => {
    const { db } = fakeDb({ registrations: [regRow()] })
    const deleteMany = vi.fn(async () => ({ count: 2 }))
    db.replacementCallLink = { count: vi.fn(async () => 2), deleteMany }
    expect((await countLinksInScope(db, scope)).replacementCalls).toBe(2)
    expect(deleteMany).not.toHaveBeenCalled()
    expect((await regenerateLinks(db, scope)).counts.replacementCalls).toBe(2)
    expect(deleteMany).toHaveBeenCalledWith({ where })
  })
  it("ends none for a list of other rows", async () => {
    const { db } = fakeDb({ leaders: [leaderRow()] })
    const deleteMany = vi.fn(async () => ({ count: 0 }))
    db.replacementCallLink = { count: vi.fn(async () => 0), deleteMany }
    await regenerateLinks(db, { leaderIds: ["ldr-1"] })
    expect(deleteMany).not.toHaveBeenCalled()
  })
})

describe("regenerateLinks — organisation-wide link (#1429)", () => {
  it("clears the organisation link by volunteer id inside the transaction, so one issued after the read is cleared too", async () => {
    const { db, calls } = fakeDb({
      registrations: [regRow({ volunteerId: "vol-1" }), regRow({ id: "r2", volunteerId: "vol-2" })],
      // Simulates a token issued between the registration read and the transaction: the update is
      // by volunteer id, never a hash list computed before it, so this one is revoked as well.
      volunteers: [{ id: "vol-1", orgLinkTokenHash: "issued-after-read" }, { id: "vol-2", orgLinkTokenHash: "also-issued" }],
    })
    const result = await regenerateLinks(db, { eventId: "evt-1" })
    // No organisation-token read before the transaction: the clear cannot be based on a stale list.
    expect(calls.volunteerWhere).toEqual([])
    expect(calls.volunteerUpdateMany).toHaveLength(1)
    expect(calls.volunteerUpdateMany[0].where).toEqual({ id: { in: ["vol-1", "vol-2"] }, orgLinkTokenHash: { not: null } })
    expect(calls.volunteerUpdateMany[0].data).toEqual({
      orgLinkTokenHash: null,
      orgLinkTokenEnc: null,
      orgLinkTokenLegacy: null,
      orgLinkIssuedAt: null,
    })
    expect(result.counts.orgLinks).toBe(2)
  })

  it("clears every organisation link of the organisation on an organisation-wide regeneration, with or without registrations", async () => {
    const { db, calls } = fakeDb({
      // No registration read at all: a member with an organisation link but no registration in the
      // list (or one registered after the read) must still lose it.
      registrations: [],
      volunteers: [{ id: "vol-9", orgLinkTokenHash: "member-without-registration" }],
    })
    await regenerateLinks(db, { organizationId: orgA })
    expect(calls.volunteerUpdateMany).toHaveLength(1)
    expect(calls.volunteerUpdateMany[0].where).toEqual({ organizationId: orgA, orgLinkTokenHash: { not: null } })
  })

  it("does not clear anything when a volunteer's link was never issued", async () => {
    const { db, calls } = fakeDb({
      registrations: [regRow({ volunteerId: "vol-1" })],
      volunteers: [{ id: "vol-1", orgLinkTokenHash: null }],
    })
    const result = await regenerateLinks(db, { eventId: "evt-1" })
    expect(calls.volunteerUpdateMany).toHaveLength(1)
    expect(calls.volunteerUpdateMany[0].where).toEqual({ id: { in: ["vol-1"] }, orgLinkTokenHash: { not: null } })
    expect(result.counts.orgLinks).toBe(0)
  })
})

describe("regenerateLinks — token rotation", () => {
  it("replaces every targeted row's token with a fresh, distinct, unique one; the old hash no longer matches", async () => {
    const oldRegToken = "old-reg-token"
    const oldLeaderToken = "old-leader-token"
    const reg = regRow({ editTokenHash: hashToken(oldRegToken) })
    const leader = leaderRow({ tokenHash: hashToken(oldLeaderToken) })
    const { db, calls } = fakeDb({ registrations: [reg], leaders: [leader] })

    await regenerateLinks(db, { eventId: "evt-1" })

    const regUpdate = calls.registrationUpdates[0]
    const leaderUpdate = calls.leaderUpdates[0]
    expect(regUpdate.id).toBe(reg.id)
    expect(leaderUpdate.id).toBe(leader.id)

    // New hash differs from the old one: registrationToken.where(oldToken) / linkToken.where(oldToken)
    // would no longer match this row.
    expect(regUpdate.data.editTokenHash).not.toBe(hashToken(oldRegToken))
    expect(leaderUpdate.data.tokenHash).not.toBe(hashToken(oldLeaderToken))
    expect(regUpdate.data.editTokenHash).toEqual(registrationToken.where("new-token-1").editTokenHash)
    expect(leaderUpdate.data.tokenHash).toEqual(linkToken.where("new-token-2").tokenHash)
  })

  it("gives distinct rows distinct tokens", async () => {
    const { db, calls } = fakeDb({ registrations: [regRow({ id: "r1" }), regRow({ id: "r2" })] })
    await regenerateLinks(db, { eventId: "evt-1" })
    const hashes = calls.registrationUpdates.map((u) => u.data.editTokenHash)
    expect(new Set(hashes).size).toBe(2)
  })

  it("rotates cancelled registrations too — an old link must stop working regardless of status", async () => {
    const { db, calls } = fakeDb({ registrations: [regRow({ id: "r1", status: "cancelled" })] })
    const result = await regenerateLinks(db, { eventId: "evt-1" })
    expect(calls.registrationUpdates).toHaveLength(1)
    expect(result.counts.registrations).toBe(1)
  })

  it("uses one db transaction for the rotation", async () => {
    const { db } = fakeDb({ registrations: [regRow()], leaders: [leaderRow()], invites: [inviteRow()] })
    const txSpy = vi.spyOn(db, "$transaction")
    await regenerateLinks(db, { eventId: "evt-1" })
    expect(txSpy).toHaveBeenCalledTimes(1)
  })
})

describe("regenerateLinks — resend", () => {
  it("sends one email per volunteer per event for registrations, not per row, and counts failures", async () => {
    const regs = [
      regRow({ id: "r1", volunteerId: "vol-1", eventId: "evt-1", status: "active" }),
      regRow({ id: "r2", volunteerId: "vol-1", eventId: "evt-1", status: "active" }), // same volunteer+event: no 2nd email
      regRow({ id: "r3", volunteerId: "vol-2", eventId: "evt-1", status: "active", volunteer: { firstName: "Dan", lastName: "D", email: "dan@x.ch" } }),
      regRow({ id: "r4", volunteerId: "vol-1", eventId: "evt-2", status: "active" }), // same volunteer, different event: separate email
    ]
    sendNotificationMock
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, reason: "smtp down" })
      .mockResolvedValueOnce({ ok: true })

    const { db } = fakeDb({ registrations: regs })
    const result = await regenerateLinks(db, { organizationId: orgA }, { resend: true })

    expect(sendNotificationMock).toHaveBeenCalledTimes(3) // vol-1/evt-1, vol-2/evt-1, vol-1/evt-2
    expect(result.resend?.registrations).toEqual({ sent: 2, failed: 1, skipped: 0 })
  })

  it("skips a volunteer whose only rows in scope are cancelled (nothing live to point to)", async () => {
    const { db } = fakeDb({ registrations: [regRow({ status: "cancelled" })] })
    const result = await regenerateLinks(db, { eventId: "evt-1" }, { resend: true })
    expect(sendNotificationMock).not.toHaveBeenCalled()
    expect(result.resend?.registrations).toEqual({ sent: 0, failed: 0, skipped: 1 })
  })

  it("skips a row without an email address", async () => {
    const { db } = fakeDb({ leaders: [leaderRow({ email: "" })] })
    const result = await regenerateLinks(db, { eventId: "evt-1" }, { resend: true })
    expect(sendNotificationMock).not.toHaveBeenCalled()
    expect(result.resend?.leaders).toEqual({ sent: 0, failed: 0, skipped: 1 })
  })

  it("resends leader links one per row and invite links via sendMemberInvite", async () => {
    sendNotificationMock.mockResolvedValue({ ok: true })
    sendMemberInviteMock.mockResolvedValue({ ok: false })
    const { db } = fakeDb({ leaders: [leaderRow({ id: "l1" }), leaderRow({ id: "l2", email: "other@x.ch" })], invites: [inviteRow()] })

    const result = await regenerateLinks(db, { eventId: "evt-1" }, { resend: true })

    expect(sendNotificationMock).toHaveBeenCalledTimes(2)
    expect(result.resend?.leaders).toEqual({ sent: 2, failed: 0, skipped: 0 })
    expect(sendMemberInviteMock).toHaveBeenCalledTimes(1)
    expect(result.resend?.invites).toEqual({ sent: 0, failed: 1, skipped: 0 })
  })

})

describe("countLinksInScope — dry run", () => {
  it("reports counts without changing anything", async () => {
    const { db, calls } = fakeDb({ registrations: [regRow(), regRow({ id: "r2" })], leaders: [leaderRow()], invites: [inviteRow()] })
    const counts = await countLinksInScope(db, { eventId: "evt-1" })
    expect(counts).toEqual({ registrations: 2, leaders: 1, invites: 1, availabilityLinks: 0, orgLinks: 0, replacementCalls: 0 })
    expect(calls.registrationUpdates).toHaveLength(0)
    expect(calls.leaderUpdates).toHaveLength(0)
    expect(calls.inviteUpdates).toHaveLength(0)
    expect(sendNotificationMock).not.toHaveBeenCalled()
  })
})

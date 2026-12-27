// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * « Je peux dépanner » (#1927) from a personal link: who and which event come from the link only,
 * joining needs the event's option, leaving never does, and each real change is noted once.
 */

const m = vi.hoisted(() => ({
  findRegistration: vi.fn(), count: vi.fn(), createMany: vi.fn(), deleteMany: vi.fn(), findEvent: vi.fn(), lock: vi.fn(), log: vi.fn(),
  blocked: vi.fn(), miss: vi.fn(), allowed: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    registration: { findFirst: m.findRegistration },
    replacementPoolMember: { count: m.count, deleteMany: m.deleteMany },
    $transaction: async (fn: (tx: unknown) => unknown) => fn({ $queryRaw: m.lock, event: { findUnique: m.findEvent }, replacementPoolMember: { createMany: m.createMany } }),
  },
}))
vi.mock("@/lib/event-log", () => ({ logEvent: m.log }))
vi.mock("@/lib/token-rate-limit", () => ({ tokenLookupsBlocked: m.blocked, recordTokenMiss: m.miss, tokenUseAllowed: m.allowed }))

import { DELETE, GET, PUT } from "@/app/api/public/registrations/[token]/replacement-pool/route"

const who = { eventId: "evt-a", volunteerId: "vol-a" }
const row = (event: object = {}, org: object = {}) => ({ ...who, event: { replacementCallsEnabled: true, personalDataAnonymizedAt: null, organization: { active: true, suspendedAt: null, ...org }, ...event } })
const call = (fn: typeof GET, method: string, body?: unknown) =>
  fn(new Request("https://x.test/api", { method, body: body ? JSON.stringify(body) : undefined }), { params: Promise.resolve({ token: "tok" }) })

beforeEach(() => {
  vi.resetAllMocks()
  m.blocked.mockResolvedValue(false)
  m.allowed.mockResolvedValue(true)
  m.findRegistration.mockResolvedValue(row())
  m.count.mockResolvedValue(0)
  m.lock.mockResolvedValue([{ id: who.volunteerId }])
  m.findEvent.mockResolvedValue({ replacementCallsEnabled: true, personalDataAnonymizedAt: null })
  m.createMany.mockResolvedValue({ count: 1 })
  m.deleteMany.mockResolvedValue({ count: 1 })
})

describe("replacement pool of a personal link", () => {
  it("says no until the person agrees, and is never cached", async () => {
    const res = await call(GET, "GET")
    expect(await res.json()).toEqual({ available: true, joined: false })
    expect(res.headers.get("Cache-Control")).toContain("no-store")
  })

  it("says nothing about the choice while the event doesn't offer it", async () => {
    m.findRegistration.mockResolvedValue(row({ replacementCallsEnabled: false }))
    expect(await (await call(GET, "GET")).json()).toEqual({ available: false })
    expect(m.count).not.toHaveBeenCalled()
  })

  it("agrees for the link's own person and event, whatever the body says, and notes it once", async () => {
    expect((await call(PUT, "PUT", { eventId: "evt-b", volunteerId: "vol-b" })).status).toBe(200)
    expect(m.createMany).toHaveBeenCalledWith({ data: [who], skipDuplicates: true })
    m.createMany.mockResolvedValue({ count: 0 })
    expect((await call(PUT, "PUT")).status).toBe(200)
    expect(m.log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ eventId: "evt-a", actor: { type: "volunteer", id: "vol-a" }, action: "replacement_pool.joined" }))
  })

  it.each([
    ["the event doesn't offer it", () => m.findRegistration.mockResolvedValue(row({ replacementCallsEnabled: false }))],
    ["the option was turned off meanwhile", () => m.findEvent.mockResolvedValue({ replacementCallsEnabled: false, personalDataAnonymizedAt: null })],
    ["the member was erased or merged meanwhile", () => m.lock.mockResolvedValue([])],
  ])("refuses to agree when %s", async (_name, set) => {
    set()
    expect((await call(PUT, "PUT")).status).toBe(409)
    expect(m.createMany).not.toHaveBeenCalled()
    expect(m.log).not.toHaveBeenCalled()
  })

  it("takes it back even with the option off, and says so again without a second note", async () => {
    m.findRegistration.mockResolvedValue(row({ replacementCallsEnabled: false }))
    expect((await call(DELETE, "DELETE")).status).toBe(200)
    expect(m.deleteMany).toHaveBeenCalledWith({ where: who })
    m.deleteMany.mockResolvedValue({ count: 0 })
    expect((await call(DELETE, "DELETE")).status).toBe(200)
    expect(m.log).toHaveBeenCalledTimes(1)
  })

  it.each([["GET", GET], ["PUT", PUT], ["DELETE", DELETE]] as const)("%s: unknown link 404 and counted, blocked 429, closed organisation refused, nothing written", async (method, fn) => {
    m.findRegistration.mockResolvedValue(null)
    expect((await call(fn, method)).status).toBe(404)
    expect(m.miss).toHaveBeenCalledTimes(1)
    m.findRegistration.mockResolvedValue(row({}, { active: false }))
    expect((await call(fn, method)).status).toBeGreaterThanOrEqual(400)
    m.blocked.mockResolvedValue(true)
    expect((await call(fn, method)).status).toBe(429)
    expect(m.createMany).not.toHaveBeenCalled()
    expect(m.deleteMany).not.toHaveBeenCalled()
  })
})

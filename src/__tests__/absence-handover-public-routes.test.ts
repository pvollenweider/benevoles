// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

// The two public routes of #1923 behind a personal link: the person's absences (organisation-wide
// link) and the handover of a series. The rules themselves are tested with a database
// (src/__integration__); here, what each route answers for each outcome.

const m = vi.hoisted(() => ({
  blocked: vi.fn(async () => false),
  allowed: vi.fn(async () => true),
  miss: vi.fn(async () => {}),
  lookup: vi.fn(),
  open: vi.fn(() => true),
  save: vi.fn(),
  end: vi.fn(),
  holder: vi.fn(),
  propose: vi.fn(),
  withdraw: vi.fn(),
  queue: vi.fn(async () => true),
}))

vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/token-rate-limit", () => ({ tokenLookupsBlocked: m.blocked, tokenUseAllowed: m.allowed, recordTokenMiss: m.miss }))
vi.mock("@/lib/org-link", () => ({ lookupOrgLink: m.lookup }))
vi.mock("@/lib/org-lifecycle", async (orig) => ({ ...(await orig<object>()), orgLinksOpen: m.open }))
vi.mock("@/lib/volunteer-absence-server", () => ({ saveAbsence: m.save, endAbsence: m.end }))
vi.mock("@/app/api/public/registrations/[token]/series/holder", async (orig) => ({ ...(await orig<object>()), seriesHolder: m.holder }))
vi.mock("@/lib/series-handover-server", () => ({ proposeHandover: m.propose, withdrawHandover: m.withdraw }))
vi.mock("@/lib/series-handover-mail", () => ({ queueHandoverOffer: m.queue }))

import * as absences from "@/app/api/public/mes-inscriptions/[token]/absences/route"
import * as handover from "@/app/api/public/registrations/[token]/series/[id]/handover/route"

// Each handler always answers; typed `Response | undefined` by its early returns.
const answered = <A extends unknown[]>(f: (...a: A) => Promise<Response | undefined>) => async (...a: A): Promise<Response> => {
  const res = await f(...a)
  if (!res) throw new Error("no response")
  return res
}
const absencePost = answered(absences.POST)
const absenceDelete = answered(absences.DELETE)
const handoverPost = answered(handover.POST)
const handoverDelete = answered(handover.DELETE)

const req = (method: string, body?: unknown, url = "http://localhost/x") =>
  new Request(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) })
const params = <T extends object>(p: T) => ({ params: Promise.resolve(p) })
const target = { id: "vol-1", organizationId: "org-1", organization: { timeZone: "Europe/Zurich" } }
const holder = { volunteerId: "vol-1", eventId: "ev-1", volunteer: { erasedAt: null, mergedIntoId: null }, event: { organization: {} } }

beforeEach(() => {
  vi.clearAllMocks()
  m.blocked.mockResolvedValue(false)
  m.allowed.mockResolvedValue(true)
  m.open.mockReturnValue(true)
  m.lookup.mockResolvedValue(target)
  m.holder.mockResolvedValue(holder)
  m.queue.mockResolvedValue(true)
})

describe("POST /api/public/mes-inscriptions/[token]/absences", () => {
  it("refuses a malformed body before reading the link", async () => {
    const res = await absencePost(req("POST", { untilDay: 12 }), params({ token: "tok" }))
    expect(res.status).toBe(400)
    expect(m.lookup).not.toHaveBeenCalled()
  })

  it("answers 404 for an unknown link and counts the miss", async () => {
    m.lookup.mockResolvedValue(null)
    const res = await absencePost(req("POST", { fromDay: "2031-03-10", untilDay: "2031-03-20" }), params({ token: "nope" }))
    expect(res.status).toBe(404)
    expect(m.miss).toHaveBeenCalled()
    expect(m.save).not.toHaveBeenCalled()
  })

  it("answers 429 when lookups are blocked or the link is used too often", async () => {
    m.blocked.mockResolvedValueOnce(true)
    expect((await absencePost(req("POST", { untilDay: "2031-03-20" }), params({ token: "tok" }))).status).toBe(429)
    m.allowed.mockResolvedValueOnce(false)
    expect((await absencePost(req("POST", { untilDay: "2031-03-20" }), params({ token: "tok" }))).status).toBe(429)
    expect(m.save).not.toHaveBeenCalled()
  })

  it("saves as the volunteer, in the organisation's zone, and returns what was cancelled", async () => {
    m.save.mockResolvedValue({ kind: "saved", absence: { id: "abs-1" }, cancelledIds: ["r1"], kept: [] })
    const res = await absencePost(req("POST", { fromDay: "2031-03-10", untilDay: "2031-03-20" }), params({ token: "tok" }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ absence: { id: "abs-1" }, cancelledIds: ["r1"], kept: [] })
    expect(m.save).toHaveBeenCalledWith(expect.objectContaining({
      owner: { volunteerId: "vol-1", organizationId: "org-1" }, actor: { type: "volunteer" }, timeZone: "Europe/Zurich",
      raw: { fromDay: "2031-03-10", untilDay: "2031-03-20" },
    }))
  })

  it("says why a range is refused, with its code, and 404 for an absence outside the link's scope", async () => {
    m.save.mockResolvedValueOnce({ kind: "invalid", error: "order" })
    const bad = await absencePost(req("POST", { fromDay: "2031-03-20", untilDay: "2031-03-10" }), params({ token: "tok" }))
    expect(bad.status).toBe(422)
    expect((await bad.json()).code).toBe("order")
    m.save.mockResolvedValueOnce({ kind: "not_found" })
    expect((await absencePost(req("POST", { untilDay: "2031-03-20", absenceId: "other" }), params({ token: "tok" }))).status).toBe(404)
  })

  it("refuses when the organisation's links are closed", async () => {
    m.open.mockReturnValue(false)
    const res = await absencePost(req("POST", { untilDay: "2031-03-20" }), params({ token: "tok" }))
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(m.save).not.toHaveBeenCalled()
  })
})

describe("DELETE /api/public/mes-inscriptions/[token]/absences", () => {
  it("ends the absence of this link's owner, 404 when there is none to end", async () => {
    m.end.mockResolvedValueOnce(true)
    const ok = await absenceDelete(req("DELETE", { absenceId: "abs-1" }), params({ token: "tok" }))
    expect(ok.status).toBe(200)
    expect(m.end).toHaveBeenCalledWith({ volunteerId: "vol-1", organizationId: "org-1" }, "abs-1", "Europe/Zurich", expect.any(Date))
    m.end.mockResolvedValueOnce(false)
    expect((await absenceDelete(req("DELETE", { absenceId: "abs-1" }), params({ token: "tok" }))).status).toBe(404)
    expect((await absenceDelete(req("DELETE", {}), params({ token: "tok" }))).status).toBe(400)
  })
})

describe("POST /api/public/registrations/[token]/series/[id]/handover", () => {
  it("answers 404 for an unknown, erased or merged holder, and counts the miss", async () => {
    for (const h of [null, { ...holder, volunteer: { erasedAt: new Date(), mergedIntoId: null } }, { ...holder, volunteer: { erasedAt: null, mergedIntoId: "v2" } }]) {
      m.holder.mockResolvedValueOnce(h)
      expect((await handoverPost(req("POST", { email: "a@example.org" }), params({ token: "tok", id: "s1" }))).status).toBe(404)
    }
    expect(m.miss).toHaveBeenCalledTimes(3)
    expect(m.propose).not.toHaveBeenCalled()
  })

  it("proposes, emails the offer and says whether the email was queued", async () => {
    const expiresAt = new Date("2031-03-17T23:00:00Z")
    m.propose.mockResolvedValue({ kind: "proposed", id: "h1", token: "secret", recipientEmail: "nadia@example.org", expiresAt })
    m.queue.mockResolvedValue(false)
    const res = await handoverPost(req("POST", { email: "nadia@example.org" }), params({ token: "tok", id: "s1" }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ handover: { id: "h1", recipientEmail: "nadia@example.org", status: "open", expiresAt: expiresAt.toISOString() }, emailQueued: false })
    // The token travels only in the email, never in the answer.
    expect(JSON.stringify(body)).not.toContain("secret")
    expect(m.propose).toHaveBeenCalledWith(expect.objectContaining({ volunteerId: "vol-1", eventId: "ev-1", seriesId: "s1", email: "nadia@example.org" }))
  })

  it("maps each refusal to its status", async () => {
    for (const [kind, status] of [["not_found", 404], ["exists", 409], ["too_many", 429], ["own_address", 422], ["invalid_email", 422], ["nothing_ahead", 422]] as const) {
      m.propose.mockResolvedValueOnce({ kind })
      expect((await handoverPost(req("POST", { email: "x@example.org" }), params({ token: "tok", id: "s1" }))).status).toBe(status)
    }
    expect(m.queue).not.toHaveBeenCalled()
  })

  it("limits proposals per link", async () => {
    m.allowed.mockResolvedValueOnce(false)
    expect((await handoverPost(req("POST", { email: "x@example.org" }), params({ token: "tok", id: "s1" }))).status).toBe(429)
    expect(m.propose).not.toHaveBeenCalled()
  })
})

describe("DELETE /api/public/registrations/[token]/series/[id]/handover", () => {
  it("withdraws the live proposal named in the query, 404 when it is no longer live", async () => {
    m.withdraw.mockResolvedValueOnce(true)
    const ok = await handoverDelete(req("DELETE", undefined, "http://localhost/x?handover=h1"), params({ token: "tok", id: "s1" }))
    expect(ok.status).toBe(200)
    expect(m.withdraw).toHaveBeenCalledWith(expect.objectContaining({ volunteerId: "vol-1", eventId: "ev-1", handoverId: "h1" }))
    m.withdraw.mockResolvedValueOnce(false)
    expect((await handoverDelete(req("DELETE", undefined, "http://localhost/x?handover=h1"), params({ token: "tok", id: "s1" }))).status).toBe(404)
  })
})

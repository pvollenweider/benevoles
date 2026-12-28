// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

/**
 * The link of a replacement call (#1927) against a real Postgres: opening it writes nothing, the
 * button takes the place and queues the emails with it, the link dies with the person's agreement,
 * and another organisation's site knows nothing of it.
 */

const site = vi.hoisted(() => ({ slug: null as string | null }))
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
vi.mock("next/headers", () => ({ headers: async () => new Headers(site.slug ? { "x-org-slug": site.slug } : {}) }))

import { POST } from "@/app/api/public/remplacement/[token]/route"
import { prisma } from "@/lib/prisma"
import { regenerateLinks, type LinkRegenerationDb } from "@/lib/link-regeneration"
import { acceptReplacementCall, loadReplacementCall, stopReplacementCalls } from "@/lib/replacement-call-server"
import { hashToken } from "@/lib/token-hash"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-replacement-call-${Date.now()}`
const DAY = new Date("2031-07-03")

describe.skipIf(!url)("the link of a replacement call (#1927)", () => {
  const orgs: string[] = []
  let orgId = ""
  let n = 0
  const org = async (data: object = {}) => {
    const o = await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: `${tag}-${++n}`, timeZone: "Europe/Zurich", publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date(), volunteerConventionEnabled: false, ...data } })
    orgs.push(o.id)
    return o
  }
  beforeAll(async () => { orgId = (await org()).id })
  afterAll(async () => {
    await prisma.notificationOutbox.deleteMany({ where: { organizationId: { in: orgs } } })
    await prisma.event.deleteMany({ where: { organizationId: { in: orgs } } })
    await prisma.volunteer.deleteMany({ where: { organizationId: { in: orgs } } })
    await prisma.organization.deleteMany({ where: { id: { in: orgs } } })
    await prisma.$disconnect()
  })

  async function setup(opts: { shift?: object; organizationId?: string } = {}) {
    const organizationId = opts.organizationId ?? orgId
    const event = await prisma.event.create({ data: { organizationId, slug: `${tag}-e${++n}`, title: "Fête", publicStatus: "published", startDate: DAY, endDate: DAY, replacementCallsEnabled: true } })
    const shift = (roleName: string, startTime: string, endTime: string, extra: object = {}) => prisma.shift.create({ data: { eventId: event.id, roleName, label: roleName, date: DAY, startTime, endTime, capacity: 5, ...extra } })
    const held = await shift("Montage", "08:00", "10:00")
    const bar = await shift("Bar", "18:00", "20:00", { capacity: 1, ...opts.shift })
    const call = async () => {
      const v = await prisma.volunteer.create({ data: { organizationId, firstName: "Noé", lastName: "Favre", email: `${tag}-${++n}@example.org` } })
      await prisma.registration.create({ data: { eventId: event.id, shiftId: held.id, volunteerId: v.id, status: "active", ...registrationToken.data(generateToken()) } })
      const member = await prisma.replacementPoolMember.create({ data: { eventId: event.id, volunteerId: v.id } })
      const token = generateToken()
      await prisma.replacementCallLink.create({ data: { eventId: event.id, shiftId: bar.id, poolMemberId: member.id, tokenHash: hashToken(token) } })
      return { token, volunteerId: v.id, email: v.email! }
    }
    const onBar = () => prisma.registration.findMany({ where: { shiftId: bar.id }, select: { volunteerId: true, status: true, source: true } })
    return { event, held, bar, call, onBar }
  }
  // A fresh client address per request: the failed-lookup budget is per IP.
  const post = async (token: string, body: unknown = { action: "accept" }) => {
    const res = await POST(new Request("http://localhost/x", { method: "POST", headers: { "x-forwarded-for": `198.51.100.${++n % 250}` }, body: JSON.stringify(body) }), { params: Promise.resolve({ token }) })
    return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") }
  }
  const state = async (token: string) => (await loadReplacementCall(token, new Date())).state

  it("shows the shift without writing anything, nor saying who the person is", async () => {
    const s = await setup()
    const c = await s.call()
    const shown = await loadReplacementCall(c.token, new Date())
    expect(shown).toMatchObject({ state: "open", details: { eventTitle: "Fête", poste: "Bar", hours: { start: "18h", end: "20h", nextDay: false } } })
    expect(JSON.stringify(shown)).not.toMatch(/Favre|Noé|example\.org/)
    expect(await s.onBar()).toEqual([])
  })

  it("takes the place once, with one confirmation and one history line", async () => {
    const s = await setup()
    const c = await s.call()
    expect(await post(c.token)).toEqual({ status: 200, body: { status: "active" }, cache: "private, no-store" })
    expect(await post(c.token)).toMatchObject({ status: 200, body: { status: "active" } })
    expect(await s.onBar()).toEqual([{ volunteerId: c.volunteerId, status: "active", source: "replacement_call" }])
    expect(await prisma.notificationOutbox.count({ where: { organizationId: orgId, dedupeKey: { startsWith: "registration_confirmation:", endsWith: `:${c.email}` } } })).toBe(1)
    expect(await prisma.eventLog.count({ where: { eventId: s.event.id, action: "registration.created" } })).toBe(1)
    expect(await state(c.token)).toBe("active")
  })

  it("sends a request on a shift under approval", async () => {
    const s = await setup({ shift: { requiresApproval: true } })
    const c = await s.call()
    expect(await post(c.token)).toMatchObject({ status: 200, body: { status: "requested" } })
    expect(await prisma.eventLog.count({ where: { eventId: s.event.id, action: "registration.requested" } })).toBe(1)
    expect(await state(c.token)).toBe("requested")
  })

  it("gives the last place to one of two people, and tells the other", async () => {
    const s = await setup()
    const calls = [await s.call(), await s.call()]
    const results = await Promise.all(calls.map((c) => post(c.token)))
    expect(results.filter((r) => r.status === 200)).toHaveLength(1)
    expect(["full", "busy"]).toContain(results.find((r) => r.status === 409)!.body.reason)
    expect(await s.onBar()).toHaveLength(1)
    const late = await s.call()
    expect(await state(late.token)).toBe("full")
  })

  it("records the convention that was shown, never one changed since", async () => {
    const o = await org({ volunteerConventionEnabled: true, volunteerCharter: "Version 1" })
    const s = await setup({ organizationId: o.id })
    const c = await s.call()
    const shown = (await loadReplacementCall(c.token, new Date())).details!.convention!
    expect(shown.text).toContain("Version 1")
    expect(await post(c.token)).toMatchObject({ status: 409, body: { reason: "convention" } })
    await prisma.organization.update({ where: { id: o.id }, data: { volunteerCharter: "Version 2" } })
    expect(await post(c.token, { action: "accept", conventionHash: shown.hash })).toMatchObject({ status: 409, body: { reason: "convention" } })
    expect(await s.onBar()).toEqual([])
    const now = (await loadReplacementCall(c.token, new Date())).details!.convention!
    expect(await post(c.token, { action: "accept", conventionHash: now.hash })).toMatchObject({ status: 200 })
    expect(await prisma.charterVersion.count({ where: { organizationId: o.id, hash: now.hash } })).toBe(1)
  })

  it("ends every call of the event for the person, and leaves their registrations", async () => {
    const s = await setup()
    const c = await s.call()
    expect(await post(c.token, { action: "stop" })).toMatchObject({ status: 200, body: { stopped: true } })
    expect(await prisma.replacementCallLink.count({ where: { eventId: s.event.id } })).toBe(0)
    expect(await prisma.registration.count({ where: { volunteerId: c.volunteerId, status: "active" } })).toBe(1)
    expect(await state(c.token)).toBe("gone")
    expect(await post(c.token)).toMatchObject({ status: 404, body: { reason: "not_in_pool" } })
  })

  it("never lets an old link act on an agreement given again, nor one ended by a regeneration", async () => {
    const s = await setup()
    const c = await s.call()
    const link = await prisma.replacementCallLink.findUniqueOrThrow({ where: { tokenHash: hashToken(c.token) } })
    // The answer has read the link; before it takes the place, the agreement is taken back and given again.
    const read = vi.spyOn(prisma.replacementCallLink, "findUnique")
    await loadReplacementCall(c.token, new Date())
    const stale = await read.mock.results[0].value
    read.mockRestore()
    await prisma.replacementPoolMember.delete({ where: { id: link.poolMemberId } })
    const again = await prisma.replacementPoolMember.create({ data: { eventId: s.event.id, volunteerId: c.volunteerId } })
    const spy = vi.spyOn(prisma.replacementCallLink, "findUnique").mockResolvedValue(stale as never)
    expect(await acceptReplacementCall({ token: c.token, conventionHash: null, now: new Date() })).toEqual({ ok: false, reason: "not_in_pool" })
    expect(await stopReplacementCalls(c.token)).toBe(false)
    spy.mockRestore()
    expect(await s.onBar()).toEqual([])
    expect(await prisma.replacementPoolMember.count({ where: { id: again.id } })).toBe(1)

    const other = await s.call()
    expect((await regenerateLinks(prisma as unknown as LinkRegenerationDb, { eventId: s.event.id })).counts.replacementCalls).toBe(1)
    expect((await post(other.token)).status).toBe(404)
  })

  it("waits for a regeneration under way, then leaves the agreement alone", async () => {
    const s = await setup()
    const c = await s.call()
    let stopping: Promise<boolean> = Promise.resolve(true)
    await prisma.$transaction(async (tx) => {
      await tx.replacementCallLink.deleteMany({ where: { eventId: s.event.id } })
      stopping = stopReplacementCalls(c.token)
      await new Promise((r) => setTimeout(r, 300))
    })
    expect(await stopping).toBe(false)
    expect(await prisma.replacementPoolMember.count({ where: { eventId: s.event.id } })).toBe(1)
  })

  it("closes once the shift has started", async () => {
    const s = await setup()
    const c = await s.call()
    await prisma.shift.update({ where: { id: s.bar.id }, data: { date: new Date("2026-01-01") } })
    expect(await state(c.token)).toBe("closed")
    expect(await post(c.token)).toMatchObject({ status: 409, body: { reason: "closed" } })
  })

  it("shows nothing and takes nothing while the organisation is suspended", async () => {
    const o = await org()
    const s = await setup({ organizationId: o.id })
    const c = await s.call()
    await prisma.organization.update({ where: { id: o.id }, data: { suspendedAt: new Date() } })
    expect(await loadReplacementCall(c.token, new Date())).toMatchObject({ state: "unavailable", details: null, contact: null })
    expect((await post(c.token)).status).toBe(403)
    expect(await s.onBar()).toEqual([])
  })

  it("answers an unknown link and another organisation's site alike, and refuses a bad body", async () => {
    const c = await (await setup()).call()
    const other = await org()
    site.slug = other.slug
    const foreign = await post(c.token)
    site.slug = null
    expect(foreign).toEqual(await post(generateToken()))
    expect(foreign.status).toBe(404)
    expect((await post(c.token, { action: "autre" })).status).toBe(400)
  })
})

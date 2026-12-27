// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

/**
 * An organiser's replacement call (#1927) against a real Postgres: one email and one link per person
 * who agreed and can come, nothing on a preview or a refusal, and an email held in the queue is
 * dropped once its agreement or its place is gone.
 */

const guard = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: guard }))
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))

import { POST } from "@/app/api/admin/events/[id]/replacement-call/route"
import { openPayload } from "@/lib/notifications/outbox"
import { outboxRecipientVerdict } from "@/lib/outbox-recipient-check"
import { REPLACEMENT_CALL_OVER_REASON, REPLACEMENT_LINK_REVOKED_REASON } from "@/lib/outbox-address-changed-reason"
import { loadOpenShiftsContext } from "@/lib/open-shifts-data"
import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { loadReplacementCall } from "@/lib/replacement-call-server"
import { loadReplacementAudiences } from "@/lib/replacement-send-server"
import { takeReplacementPlace } from "@/lib/replacement-take-server"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-replacement-send-${Date.now()}`
const DAY = new Date("2031-07-03")

describe.skipIf(!url)("POST /api/admin/events/[id]/replacement-call (#1927)", () => {
  let orgId = ""
  let otherId = ""
  let n = 0
  beforeAll(async () => {
    const org = (slug: string) => prisma.organization.create({ data: { name: `Asso ${slug}`, slug, timeZone: "Europe/Zurich", publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date(), volunteerConventionEnabled: false } })
    orgId = (await org(tag)).id
    otherId = (await org(`${tag}-other`)).id
  })
  afterAll(async () => {
    const organizationId = { in: [orgId, otherId] }
    await prisma.notificationOutbox.deleteMany({ where: { organizationId } })
    await prisma.orgLog.deleteMany({ where: { organizationId } })
    await prisma.event.deleteMany({ where: { organizationId } })
    await prisma.volunteer.deleteMany({ where: { organizationId } })
    await prisma.organization.deleteMany({ where: { id: organizationId } })
    await prisma.$disconnect()
  })

  async function setup(opts: { event?: object; shift?: object } = {}) {
    const event = await prisma.event.create({ data: { organizationId: orgId, slug: `${tag}-e${++n}`, title: "Fête", publicStatus: "published", registrationsOpen: false, startDate: DAY, endDate: DAY, replacementCallsEnabled: true, ...opts.event } })
    const shift = (roleName: string, startTime: string, endTime: string, extra: object = {}) => prisma.shift.create({ data: { eventId: event.id, roleName, label: roleName, date: DAY, startTime, endTime, capacity: 5, ...extra } })
    const held = await shift("Montage", "08:00", "10:00")
    const bar = await shift("Bar", "18:00", "20:00", { capacity: 1, ...opts.shift })
    const register = (volunteerId: string, shiftId: string, status = "active") => prisma.registration.create({ data: { eventId: event.id, shiftId, volunteerId, status, ...registrationToken.data(generateToken()) } })
    const person = async (agreed = true) => {
      const v = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Noé", lastName: `Favre ${++n}`, email: `${tag}-${n}@example.org` } })
      await register(v.id, held.id)
      if (agreed) await prisma.replacementPoolMember.create({ data: { eventId: event.id, volunteerId: v.id } })
      return v
    }
    const mails = async () => (await prisma.notificationOutbox.findMany({ where: { organizationId: orgId, dedupeKey: { startsWith: "replacement-call:" } } })).map((r) => openPayload(r.payload)).filter((p) => (p.data as { shift: { id: string } }).shift.id === bar.id)
    return { event, bar, register, person, mails }
  }
  const post = async (eventId: string, body: object, organizationId = orgId) => {
    guard.mockResolvedValue({ db: getOrgClient(organizationId), organizationId, session: { user: { id: "u1", name: "Élodie" } } })
    const res = await POST(new Request("http://localhost/x", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id: eventId }) })
    return { status: res.status, body: await res.json() }
  }

  it("writes to those who agreed, with a link each that opens the call, even with sign-ups closed", async () => {
    const s = await setup()
    const [a, b] = [await s.person(), await s.person()]
    await s.person(false)
    const preview = await post(s.event.id, { shiftId: s.bar.id, note: "Merci !", dryRun: true })
    expect(preview).toMatchObject({ status: 200, body: { recipients: 2, preview: { subject: "Fête : peux-tu dépanner ?" } } })
    expect(preview.body.preview.html).toContain("Merci !")
    expect(await prisma.replacementCallLink.count({ where: { eventId: s.event.id } })).toBe(0)
    expect(await s.mails()).toEqual([])

    expect(await post(s.event.id, { shiftId: s.bar.id })).toEqual({ status: 200, body: { sent: 2 } })
    const mails = await s.mails()
    expect(mails.map((m) => m.recipient.email).sort()).toEqual([a.email, b.email].sort())
    const tokens = mails.map((m) => (m.data as { callToken: string }).callToken)
    expect(new Set(tokens).size).toBe(2)
    for (const t of tokens) expect((await loadReplacementCall(t, new Date())).state).toBe("open")
    expect(await prisma.targetedMessage.findMany({ where: { eventId: s.event.id }, select: { subject: true, recipientCount: true } })).toEqual([{ subject: "Peux-tu dépanner ?", recipientCount: 2 }])
    expect(await prisma.eventLog.count({ where: { eventId: s.event.id, action: "message.sent" } })).toBe(1)
  })

  it.each<[string, Parameters<typeof setup>[0], ((s: Awaited<ReturnType<typeof setup>>) => Promise<unknown>)?]>([
    ["calls are off", { event: { replacementCallsEnabled: false } }],
    ["the event is a draft", { event: { publicStatus: "draft" } }],
    ["the shift has started", { shift: { date: new Date("2026-01-01") } }],
    ["the shift is closed", { shift: { status: "closed" } }],
    ["someone waits for it", { shift: { capacity: 2, waitlistEnabled: true } }, async (s) => s.register((await s.person(false)).id, s.bar.id, "waiting")],
    ["the last place is held by an offer", {}, async (s) => s.register((await s.person(false)).id, s.bar.id, "offered")],
  ])("refuses when %s, and sends nothing", async (_n, opts, change) => {
    const s = await setup(opts)
    await s.person()
    await change?.(s)
    expect((await post(s.event.id, { shiftId: s.bar.id })).status).toBe(409)
    expect(await prisma.replacementCallLink.count({ where: { eventId: s.event.id } })).toBe(0)
    expect(await s.mails()).toEqual([])
  })

  it("refuses when nobody can come, another event's shift, and another organisation's event", async () => {
    const s = await setup()
    await s.person(false)
    expect((await post(s.event.id, { shiftId: s.bar.id })).status).toBe(409)
    const t = await setup()
    await t.person()
    expect((await post(t.event.id, { shiftId: s.bar.id })).status).toBe(409)
    expect((await post(t.event.id, { shiftId: t.bar.id }, otherId)).status).toBe(404)
    expect(await t.mails()).toEqual([])
  })

  it.each<[string, string, Parameters<typeof setup>[0], ((s: Awaited<ReturnType<typeof setup>>, v: { id: string }) => Promise<unknown>)?]>([
    ["role_limit", "role_limit", { shift: { maxPerVolunteer: 1 } }, async (s, v) => { const other = await prisma.shift.create({ data: { eventId: s.event.id, roleName: "Bar", label: "Bar", date: DAY, startTime: "12:00", endTime: "13:00", capacity: 2 } }); await s.register(v.id, other.id) }],
    ["incomplete", "incomplete", { event: { requirePhone: true } }],
    ["age", "minimum_age", { shift: { minAge: 18 } }],
    ["workload", "workload", { event: { workloadProtectionEnabled: true, workloadPolicy: {} } }],
    ["overlap", "overlap", {}, async (s, v) => { const other = await prisma.shift.create({ data: { eventId: s.event.id, roleName: "Caisse", label: "Caisse", date: DAY, startTime: "19:00", endTime: "21:00", capacity: 2 } }); await s.register(v.id, other.id) }],
  ])("leaves out (%s) whom the link would refuse (%s)", async (reason, refusal, opts, change) => {
    const s = await setup(opts)
    const v = await s.person()
    await change?.(s, v)
    const db = getOrgClient(orgId)
    const [{ audience }] = await loadReplacementAudiences(db, (await loadOpenShiftsContext(db, s.event.id))!, s.bar.id)
    expect(audience.recipients).toEqual([])
    expect(audience.leftOut.map((l) => l.reason)).toEqual([reason])
    expect(await prisma.$transaction((tx) => takeReplacementPlace(tx, { eventId: s.event.id, shiftId: s.bar.id, volunteerId: v.id, token: generateToken(), charter: null }))).toEqual({ ok: false, reason: refusal })
  })

  it("calls for a shift beyond the rolling window, which the link accepts", async () => {
    const s = await setup({ event: { openWeeksAhead: 2 } })
    const v = await s.person()
    expect(await post(s.event.id, { shiftId: s.bar.id })).toEqual({ status: 200, body: { sent: 1 } })
    expect(await prisma.$transaction((tx) => takeReplacementPlace(tx, { eventId: s.event.id, shiftId: s.bar.id, volunteerId: v.id, token: generateToken(), charter: null }))).toMatchObject({ ok: true })
  })

  it("drops a queued email once someone waits for the place, or the person left the event", async () => {
    const s = await setup({ shift: { capacity: 2, waitlistEnabled: true } })
    const [a, b] = [await s.person(), await s.person()]
    await post(s.event.id, { shiftId: s.bar.id })
    const mails = await s.mails()
    const of = (v: { id: string }) => mails.find((m) => m.volunteerId === v.id)!
    await prisma.registration.updateMany({ where: { volunteerId: a.id }, data: { status: "cancelled" } })
    expect(await outboxRecipientVerdict(of(a))).toBe(REPLACEMENT_CALL_OVER_REASON)
    // Two free places: the email does not promise a single one.
    expect((of(b).data as { placesFree: number }).placesFree).toBe(2)
    expect(await outboxRecipientVerdict(of(b))).toBeNull()
    await s.register((await s.person(false)).id, s.bar.id, "waiting")
    expect(await outboxRecipientVerdict(of(b))).toBe(REPLACEMENT_CALL_OVER_REASON)
  })

  it("drops an email still in the queue once the agreement or the place is gone", async () => {
    const s = await setup()
    const [a, b] = [await s.person(), await s.person()]
    await post(s.event.id, { shiftId: s.bar.id })
    const mails = await s.mails()
    const of = (v: { id: string }) => mails.find((m) => m.volunteerId === v.id)!
    expect(await outboxRecipientVerdict(of(a))).toBeNull()
    await prisma.replacementPoolMember.deleteMany({ where: { volunteerId: a.id } })
    expect(await outboxRecipientVerdict(of(a))).toBe(REPLACEMENT_LINK_REVOKED_REASON)
    await s.register((await s.person(false)).id, s.bar.id)
    expect(await outboxRecipientVerdict(of(b))).toBe(REPLACEMENT_CALL_OVER_REASON)
  })
})

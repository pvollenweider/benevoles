// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { takeReplacementPlace } from "@/lib/replacement-take-server"
import { registrationToken } from "@/lib/token-vault"
import { hashCharterText } from "@/lib/charter-hash"
import { resolveCharterText } from "@/lib/volunteer-charter"
import { generateToken } from "@/lib/utils"

/**
 * Taking a freed place from a replacement call against a real Postgres (#1927): the last place goes
 * to one person only, the waitlist comes first, nobody is put on a waitlist, and what the person or
 * the event no longer allows is refused with nothing written.
 */

const url = process.env.DATABASE_URL
const tag = `int-replacement-take-${Date.now()}`
const DAY = new Date("2031-07-03")

describe.skipIf(!url)("takeReplacementPlace on Postgres (#1927)", () => {
  const orgs: string[] = []
  let n = 0

  const org = async (data: object = {}) => {
    const o = await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: `${tag}-${++n}`, timeZone: "Europe/Zurich", volunteerConventionEnabled: false, ...data } })
    orgs.push(o.id)
    return o.id
  }
  let orgId = ""
  beforeAll(async () => { orgId = await org() })
  afterAll(async () => {
    await prisma.event.deleteMany({ where: { organizationId: { in: orgs } } })
    await prisma.volunteer.deleteMany({ where: { organizationId: { in: orgs } } })
    await prisma.organization.deleteMany({ where: { id: { in: orgs } } })
    await prisma.$disconnect()
  })

  /** An event with a shift the callers already hold (« Montage ») and the one to fill (« Bar »). */
  async function setup(opts: { event?: object; shift?: object; organizationId?: string } = {}) {
    const organizationId = opts.organizationId ?? orgId
    const event = await prisma.event.create({ data: { organizationId, slug: `${tag}-e${++n}`, title: "Fête", publicStatus: "published", startDate: DAY, endDate: DAY, replacementCallsEnabled: true, ...opts.event } })
    const shift = (roleName: string, startTime: string, endTime: string, extra: object = {}) =>
      prisma.shift.create({ data: { eventId: event.id, roleName, label: roleName, date: DAY, startTime, endTime, capacity: 5, ...extra } })
    const held = await shift("Montage", "08:00", "10:00")
    const bar = await shift("Bar", "18:00", "20:00", { capacity: 1, ...opts.shift })
    const register = (volunteerId: string, shiftId: string, status = "active", extra: object = {}) =>
      prisma.registration.create({ data: { eventId: event.id, shiftId, volunteerId, status, ...registrationToken.data(generateToken()), ...extra } })
    const person = async (extra: object = {}) => {
      const v = await prisma.volunteer.create({ data: { organizationId, firstName: "Noé", lastName: "Favre", email: `${tag}-${++n}@example.org`, ...extra } })
      await register(v.id, held.id)
      await prisma.replacementPoolMember.create({ data: { eventId: event.id, volunteerId: v.id } })
      return v.id
    }
    const take = (volunteerId: string, charter: { hash: string; at: Date } | null = null) =>
      prisma.$transaction((tx) => takeReplacementPlace(tx, { eventId: event.id, shiftId: bar.id, volunteerId, token: generateToken(), charter }))
    const onBar = () => prisma.registration.findMany({ where: { shiftId: bar.id }, select: { volunteerId: true, status: true, source: true } })
    return { event, held, bar, shift, register, person, take, onBar }
  }

  it("gives the place, and says the same again on a second click without a second registration", async () => {
    const s = await setup()
    const v = await s.person()
    await prisma.shiftDecline.create({ data: { shiftId: s.bar.id, volunteerId: v } })
    const first = await s.take(v)
    expect(first).toMatchObject({ ok: true, status: "active", created: true })
    expect(await s.take(v)).toEqual({ ...first, created: false })
    expect(await s.onBar()).toEqual([{ volunteerId: v, status: "active", source: "replacement_call" }])
    expect(await prisma.shiftDecline.count({ where: { shiftId: s.bar.id } })).toBe(0)
  })

  it("gives the last place to one of two people answering at once, the other never waits", async () => {
    const s = await setup({ shift: { waitlistEnabled: true } })
    const people = [await s.person(), await s.person()]
    const results = await Promise.all(people.map((v) => s.take(v)))
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, reason: "full" })
    expect(await s.onBar()).toHaveLength(1)
  })

  it("makes a request on a shift under approval", async () => {
    const s = await setup({ shift: { requiresApproval: true } })
    expect(await s.take(await s.person())).toMatchObject({ ok: true, status: "requested" })
  })

  it.each([["registrations are closed", { registrationsOpen: false }], ["the date is beyond the rolling window", { openWeeksAhead: 1 }]])("works when %s: the organiser asked", async (_n, event) => {
    const s = await setup({ event })
    expect(await s.take(await s.person())).toMatchObject({ ok: true })
  })

  it("accepts a required phone given at sign-up only, and keeps it on the new place", async () => {
    const s = await setup({ event: { requirePhone: true } })
    const v = await s.person()
    await prisma.registration.updateMany({ where: { volunteerId: v }, data: { phone: "079 000 00 00" } })
    expect(await s.take(v)).toMatchObject({ ok: true })
    expect(await prisma.registration.findFirst({ where: { shiftId: s.bar.id }, select: { phone: true } })).toEqual({ phone: "079 000 00 00" })
  })

  type Setup = Awaited<ReturnType<typeof setup>>
  const cases: [string, string, Parameters<typeof setup>[0], ((s: Setup, v: string) => Promise<unknown>)?][] = [
    ["someone is on the waitlist", "waitlist", { shift: { waitlistEnabled: true } }, async (s) => s.register(await s.person(), s.bar.id, "waiting", { waitingPosition: 1 })],
    ["the person is on that waitlist themselves", "waitlist", { shift: { waitlistEnabled: true } }, (s, v) => s.register(v, s.bar.id, "waiting", { waitingPosition: 1 })],
    ["the place is offered to someone", "full", {}, async (s) => s.register(await s.person(), s.bar.id, "offered")],
    ["the agreement was taken back", "not_in_pool", {}, (s, v) => prisma.replacementPoolMember.deleteMany({ where: { volunteerId: v } })],
    ["the person has no place left on the event", "not_in_pool", {}, (s, v) => prisma.registration.updateMany({ where: { volunteerId: v }, data: { status: "cancelled" } })],
    ["the person was erased", "not_in_pool", {}, (s, v) => prisma.volunteer.update({ where: { id: v }, data: { erasedAt: new Date() } })],
    ["the person is away that day", "absent", {}, (s, v) => prisma.volunteerAbsence.create({ data: { organizationId: orgId, volunteerId: v, fromDay: DAY, untilDay: DAY, createdByType: "volunteer" } })],
    ["calls were turned off", "closed", {}, (s) => prisma.event.update({ where: { id: s.event.id }, data: { replacementCallsEnabled: false } })],
    ["the event is no longer published", "closed", {}, (s) => prisma.event.update({ where: { id: s.event.id }, data: { publicStatus: "draft" } })],
    ["the shift is cancelled", "closed", {}, (s) => prisma.shift.update({ where: { id: s.bar.id }, data: { status: "cancelled" } })],
    ["the shift has started", "closed", {}, (s) => prisma.shift.update({ where: { id: s.bar.id }, data: { date: new Date("2026-01-01") } })],
    ["the poste is reserved to others", "reserved", { shift: { reservedTags: ["caisse"] } }],
    ["the birth date a minimum age needs is unknown", "minimum_age", { shift: { minAge: 18 } }],
    ["another mission overlaps", "overlap", {}, async (s, v) => s.register(v, (await s.shift("Caisse", "19:00", "21:00")).id)],
    ["the phone is required and missing", "incomplete", { event: { requirePhone: true } }],
    ["a required answer is missing", "incomplete", {}, (s) => prisma.eventQuestion.create({ data: { eventId: s.event.id, label: "Permis", type: "yesno", required: true } })],
  ]
  it.each(cases)("refuses when %s (%s), and writes nothing", async (_name, reason, opts, change) => {
    const s = await setup(opts)
    const v = await s.person()
    await change?.(s, v)
    const before = await s.onBar()
    expect(await s.take(v)).toEqual({ ok: false, reason })
    expect(await s.onBar()).toEqual(before)
  })

  it("never gives a place to another organisation's member", async () => {
    const s = await setup()
    const other = await prisma.volunteer.create({ data: { organizationId: await org(), firstName: "Léa", lastName: "Roy", email: `${tag}-other@example.org` } })
    await prisma.replacementPoolMember.create({ data: { eventId: s.event.id, volunteerId: other.id } })
    expect(await s.take(other.id)).toEqual({ ok: false, reason: "not_in_pool" })
  })

  it("asks for the convention as it reads now, and keeps the proof", async () => {
    const s = await setup({ organizationId: await org({ volunteerConventionEnabled: true, volunteerCharter: "Notre convention." }) })
    const v = await s.person()
    expect(await s.take(v)).toEqual({ ok: false, reason: "convention" })
    expect(await s.take(v, { hash: hashCharterText("Un ancien texte."), at: new Date() })).toEqual({ ok: false, reason: "convention" })
    const { volunteerCharter, hasOrgInsurance } = await prisma.organization.findUniqueOrThrow({ where: { id: s.event.organizationId! } })
    const hash = hashCharterText(resolveCharterText(volunteerCharter, hasOrgInsurance))
    expect(await s.take(v, { hash, at: new Date() })).toMatchObject({ ok: true })
    expect(await prisma.registration.findFirst({ where: { shiftId: s.bar.id }, select: { charterAcceptedHash: true } })).toEqual({ charterAcceptedHash: hash })
  })
})

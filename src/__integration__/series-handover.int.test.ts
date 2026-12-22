// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll } from "vitest"

/**
 * Handover of a series against a real Postgres (#1923, lot 5d): the confirmed dates pass to the
 * person in one transaction or not at all, the holder's personal link never changes hands, the
 * places never reach the waitlist in between, a preview writes nothing, an organiser's approval
 * holds the places with the holder until it is given.
 */

import { prisma } from "@/lib/prisma"
import { acceptHandover, decideHandover, expireHandovers, previewHandover, proposeHandover, refuseHandover, withdrawHandover } from "@/lib/series-handover-server"
import { registrationToken } from "@/lib/token-vault"
import { runMemberErasure } from "@/lib/member-erasure-transaction"
import { runMemberMerge } from "@/lib/member-merge-transaction"
import { getOrgClient } from "@/lib/prisma-org"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-handover-${Date.now()}`
const NOW = new Date("2031-03-01T08:00:00Z")
const TZ = "Europe/Zurich"
const TUESDAYS = ["2031-03-04", "2031-03-11", "2031-03-18"]

describe.skipIf(!url)("handover of a series on Postgres (#1923, lot 5d)", () => {
  let orgId = ""
  let otherOrgId = ""
  let n = 0

  beforeAll(async () => {
    const org = (slug: string) => prisma.organization.create({
      data: { name: `Asso ${slug}`, slug, timeZone: TZ, publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() },
    })
    orgId = (await org(tag)).id
    otherOrgId = (await org(`${tag}-other`)).id
  })
  afterAll(async () => {
    for (const id of [orgId, otherOrgId]) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: id } })
      await prisma.orgLog.deleteMany({ where: { organizationId: id } })
      await prisma.event.deleteMany({ where: { organizationId: id } })
      await prisma.volunteer.deleteMany({ where: { organizationId: id } })
      await prisma.organization.deleteMany({ where: { id } })
    }
    await prisma.$disconnect()
  })

  async function member(organizationId: string, firstName = "Thomas", lastName = "Weber") {
    return prisma.volunteer.create({ data: { organizationId, firstName, lastName: `${lastName} ${++n}`, email: `${tag}-${n}@example.org` } })
  }

  /** An event with a weekly rule, three Tuesdays, and Thomas's series holding them. */
  async function setup(opts: { approval?: boolean; deadlineDays?: number | null; capacity?: number; requiresApproval?: boolean; waitingOn?: string } = {}) {
    const event = await prisma.event.create({
      data: {
        organizationId: orgId, slug: `${tag}-e${++n}`, title: "Bar du vendredi", publicStatus: "published",
        startDate: new Date("2031-01-01"), endDate: new Date("2031-12-31"), cancelDeadlineDays: opts.deadlineDays ?? null,
        shiftSwapsApproval: opts.approval ?? false,
      },
    })
    const rule = await prisma.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Bar", label: "Bar", weekdays: [2], startTime: "18:00", endTime: "22:00", slotMinutes: 240, capacity: opts.capacity ?? 1, fromDate: new Date("2031-01-01"), untilDate: new Date("2031-12-31") },
    })
    const holder = await member(orgId)
    const series = await prisma.registrationSeries.create({
      data: { eventId: event.id, recurrenceId: rule.id, volunteerId: holder.id, startTime: "18:00", fromDay: new Date(TUESDAYS[0]) },
    })
    const regs = []
    for (const day of TUESDAYS) {
      const shift = await prisma.shift.create({
        data: { eventId: event.id, recurrenceId: rule.id, roleName: "Bar", label: "Bar", date: new Date(day), startTime: "18:00", endTime: "22:00", capacity: opts.capacity ?? 1, waitlistEnabled: true, requiresApproval: opts.requiresApproval ?? false },
      })
      const status = opts.waitingOn === day ? "waiting" : "active"
      regs.push(await prisma.registration.create({
        data: { eventId: event.id, shiftId: shift.id, volunteerId: holder.id, status, seriesId: series.id, source: "public_form", waitingPosition: status === "waiting" ? 1 : null, ...registrationToken.data(generateToken()) },
        include: { shift: true },
      }))
    }
    return { event, rule, holder, series, regs }
  }

  const propose = async (s: Awaited<ReturnType<typeof setup>>, email: string) => {
    const out = await proposeHandover({ volunteerId: s.holder.id, eventId: s.event.id, seriesId: s.series.id, email, now: NOW })
    if (out.kind !== "proposed") throw new Error(`not proposed: ${out.kind}`)
    return out
  }
  const accept = async (token: string, profile?: { firstName: string; lastName: string }) => {
    const preview = await previewHandover({ token, profile, now: NOW })
    if (preview.kind !== "preview") return preview
    return acceptHandover({ token, termsHash: preview.termsHash, profile, charter: null, now: NOW })
  }

  it("passes every confirmed date to a member, with their own links, and stops the holder's series", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, days } = await propose(s, sofia.email!.toUpperCase())
    expect(days).toEqual(TUESDAYS)

    const out = await accept(token)
    expect(out).toMatchObject({ kind: "applied", recipientId: sofia.id, days: { transfer: TUESDAYS, kept: [], dropped: [] } })
    for (const r of s.regs) expect((await prisma.registration.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("cancelled")
    const theirs = await prisma.registration.findMany({ where: { volunteerId: sofia.id, eventId: s.event.id }, select: { status: true, editTokenHash: true, seriesId: true } })
    expect(theirs).toHaveLength(3)
    expect(theirs.every((r) => r.status === "active")).toBe(true)
    // New tokens: the holder's personal link never reaches the person.
    const holderHashes = new Set(s.regs.map((r) => r.editTokenHash))
    expect(theirs.some((r) => holderHashes.has(r.editTokenHash))).toBe(false)
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: s.series.id } })).status).toBe("stopped")
    const newSeries = await prisma.registrationSeries.findUniqueOrThrow({ where: { id: theirs[0].seriesId! } })
    expect(newSeries).toMatchObject({ volunteerId: sofia.id, recurrenceId: s.rule.id, status: "active", startTime: "18:00" })
    expect((await prisma.seriesHandover.findFirstOrThrow({ where: { seriesId: s.series.id } })).status).toBe("applied")
  })

  it("writes nothing for a preview, and asks a person with no record for their name first", async () => {
    const s = await setup()
    const address = `${tag}-new-${++n}@example.org`
    const { token } = await propose(s, address)
    expect(await previewHandover({ token, now: NOW })).toEqual({ kind: "needs_profile" })
    const preview = await previewHandover({ token, profile: { firstName: "Léa", lastName: "Morand" }, now: NOW })
    expect(preview).toMatchObject({ kind: "preview", needsApproval: false, days: { transfer: TUESDAYS } })
    // The trial's record and cancellations were rolled back.
    expect(await prisma.volunteer.count({ where: { organizationId: orgId, email: address } })).toBe(0)
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)

    const out = await accept(token, { firstName: "Léa", lastName: "Morand" })
    expect(out.kind).toBe("applied")
    expect(await prisma.volunteer.findFirstOrThrow({ where: { organizationId: orgId, email: address } })).toMatchObject({ firstName: "Léa", lastName: "Morand" })
  })

  it("passes nothing when one date cannot be taken, and says why", async () => {
    const s = await setup({ capacity: 2 })
    const sofia = await member(orgId, "Sofia", "Rossi")
    // Sofia already works an overlapping shift on the second Tuesday.
    const other = await prisma.shift.create({ data: { eventId: s.event.id, roleName: "Caisse", label: "Caisse", date: new Date(TUESDAYS[1]), startTime: "19:00", endTime: "21:00", capacity: 2 } })
    await prisma.registration.create({ data: { eventId: s.event.id, shiftId: other.id, volunteerId: sofia.id, status: "active", source: "public_form", ...registrationToken.data(generateToken()) } })
    const { token } = await propose(s, sofia.email!)
    const out = await previewHandover({ token, now: NOW })
    expect(out).toMatchObject({ kind: "refused", reason: "overlap" })
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: s.series.id } })).status).toBe("active")
  })

  it("keeps a date past its deadline with the holder and withdraws a waitlist entry the ordinary way", async () => {
    // Deadline of 7 days: the 4 March date is already past it on 1 March.
    const s = await setup({ deadlineDays: 7, waitingOn: TUESDAYS[2] })
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token } = await propose(s, sofia.email!)
    const out = await accept(token)
    expect(out).toMatchObject({ kind: "applied", days: { transfer: [TUESDAYS[1]], kept: [TUESDAYS[0]], dropped: [TUESDAYS[2]] } })
    const status = async (i: number) => (await prisma.registration.findUniqueOrThrow({ where: { id: s.regs[i].id } })).status
    expect(await status(0)).toBe("active")
    expect(await status(1)).toBe("cancelled")
    expect(await status(2)).toBe("cancelled")
  })

  it("asks the person to read again when the dates changed after the preview", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token } = await propose(s, sofia.email!)
    const preview = await previewHandover({ token, now: NOW })
    if (preview.kind !== "preview") throw new Error("no preview")
    await prisma.registration.update({ where: { id: s.regs[2].id }, data: { status: "cancelled" } })
    const out = await acceptHandover({ token, termsHash: preview.termsHash, charter: null, now: NOW })
    expect(out).toMatchObject({ kind: "new_terms", days: { transfer: TUESDAYS.slice(0, 2) } })
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(2)
  })

  it("holds an accepted handover for an organiser when the event asks for approval, then applies it", async () => {
    const s = await setup({ approval: true })
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, id } = await propose(s, sofia.email!)
    expect(await accept(token)).toMatchObject({ kind: "approval" })
    // Meanwhile the places stay the holder's, the person's agreement is kept.
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)
    expect(await prisma.seriesHandover.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "approval", recipientId: sofia.id })

    // Another organisation's admin never reaches it.
    expect(await decideHandover({ organizationId: otherOrgId, eventId: s.event.id, handoverId: id, approve: true, adminId: "adm-x", now: NOW })).toEqual({ kind: "not_found" })
    const out = await decideHandover({ organizationId: orgId, eventId: s.event.id, handoverId: id, approve: true, adminId: "adm-1", now: NOW })
    expect(out).toMatchObject({ kind: "applied", recipientId: sofia.id })
    expect(await prisma.seriesHandover.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "applied", decidedById: "adm-1" })
  })

  it("lets the holder withdraw, the person refuse, and ends unanswered proposals", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    const first = await propose(s, sofia.email!)
    // One live proposal per series.
    expect((await proposeHandover({ volunteerId: s.holder.id, eventId: s.event.id, seriesId: s.series.id, email: "x@example.org", now: NOW })).kind).toBe("exists")
    expect(await withdrawHandover({ volunteerId: s.holder.id, eventId: s.event.id, handoverId: first.id, now: NOW })).toBe(true)
    expect(await previewHandover({ token: first.token, now: NOW })).toEqual({ kind: "gone" })

    const second = await propose(s, sofia.email!)
    expect(await refuseHandover({ token: second.token, now: NOW })).toBe(true)
    expect(await accept(second.token)).toEqual({ kind: "gone" })

    const third = await propose(s, sofia.email!)
    expect(await expireHandovers(new Date(NOW.getTime() + 8 * 24 * 3600_000))).toBeGreaterThanOrEqual(1)
    expect((await prisma.seriesHandover.findUniqueOrThrow({ where: { id: third.id } })).status).toBe("expired")
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)
  })

  it("erases the proposals addressed to a member along with their data", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { id } = await propose(s, sofia.email!)
    await runMemberErasure(getOrgClient(orgId), orgId, { type: "admin", id: "adm-1" }, sofia.id, NOW)
    expect(await prisma.seriesHandover.findUnique({ where: { id } })).toBeNull()
    // The holder's series is untouched.
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)
  })

  it("stops every step once the organisation is suspended or the event archived", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token } = await propose(s, sofia.email!)
    await prisma.event.update({ where: { id: s.event.id }, data: { publicStatus: "archived" } })
    expect(await previewHandover({ token, now: NOW })).toEqual({ kind: "gone" })
    expect(await acceptHandover({ token, termsHash: "x", charter: null, now: NOW })).toEqual({ kind: "gone" })
    expect((await proposeHandover({ volunteerId: s.holder.id, eventId: s.event.id, seriesId: s.series.id, email: "z@example.org", now: NOW })).kind).toBe("not_found")
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)
  })

  it("ends a live proposal addressed to a record merged into another, rather than create a second record", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    const duplicate = await member(orgId, "Sofia", "Rossi")
    const { id, token } = await propose(s, duplicate.email!)
    await runMemberMerge(getOrgClient(orgId), orgId, { type: "admin", id: "adm-1" }, sofia.id, duplicate.id, {})
    expect((await prisma.seriesHandover.findUniqueOrThrow({ where: { id } })).status).toBe("impossible")
    expect(await previewHandover({ token, now: NOW })).toEqual({ kind: "gone" })
  })

  it("refuses a person who declared an absence on a date to take over (#1923), and the series stays", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    await prisma.volunteerAbsence.create({ data: { organizationId: orgId, volunteerId: sofia.id, fromDay: new Date(TUESDAYS[1]), untilDay: new Date(TUESDAYS[1]) } })
    const { token } = await propose(s, sofia.email!)
    expect(await previewHandover({ token, now: NOW })).toMatchObject({ kind: "refused", reason: "absent" })
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(TUESDAYS.length)
  })

  it("refuses the holder's own address, a bad address and a series of someone else", async () => {
    const s = await setup()
    const base = { volunteerId: s.holder.id, eventId: s.event.id, seriesId: s.series.id, now: NOW }
    expect(await proposeHandover({ ...base, email: s.holder.email! })).toEqual({ kind: "own_address" })
    expect(await proposeHandover({ ...base, email: "pas une adresse" })).toEqual({ kind: "invalid_email" })
    const stranger = await member(otherOrgId)
    expect(await proposeHandover({ ...base, volunteerId: stranger.id, email: "a@example.org" })).toEqual({ kind: "not_found" })
    // Five a day per holder, withdrawn ones included: no mailer out of a propose-withdraw loop.
    for (let i = 0; i < 5; i++) {
      const out = await proposeHandover({ ...base, email: `loop-${i}@example.org` })
      if (out.kind !== "proposed") throw new Error(out.kind)
      await withdrawHandover({ volunteerId: s.holder.id, eventId: s.event.id, handoverId: out.id, now: NOW })
    }
    expect(await proposeHandover({ ...base, email: "sixth@example.org" })).toEqual({ kind: "too_many" })
  })
})

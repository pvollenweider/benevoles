// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest"

// Emails are delivered after the response: no request scope here.
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))

/**
 * Handover of a series against a real Postgres (#1923, lot 5d): the confirmed dates pass to the
 * person in one transaction or not at all, the holder's personal link never changes hands, the
 * places never reach the waitlist in between, a preview writes nothing, an organiser's approval
 * holds the places with the holder until it is given.
 */

import { prisma } from "@/lib/prisma"
import { acceptHandover, decideHandover, expireHandovers, loadHandoverOffer, previewHandover, proposeHandover, refuseHandover, withdrawHandover } from "@/lib/series-handover-server"
import { registrationToken } from "@/lib/token-vault"
import { runMemberErasure } from "@/lib/member-erasure-transaction"
import { runMemberMerge } from "@/lib/member-merge-transaction"
import { getOrgClient } from "@/lib/prisma-org"
import { loadOrganiserHandovers } from "@/lib/series-handover-admin"
import { generateToken } from "@/lib/utils"
import { openPayload } from "@/lib/notifications/outbox"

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
      // No convention here: the cases about it switch it on themselves.
      data: { name: `Asso ${slug}`, slug, timeZone: TZ, publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date(), volunteerConventionEnabled: false },
    })
    orgId = (await org(tag)).id
    otherOrgId = (await org(`${tag}-other`)).id
    // The organiser told when a handover waits for approval.
    await prisma.adminUser.create({ data: { organizationId: orgId, email: `${tag}-admin@example.org`, name: "Claire Favre", passwordHash: "x", role: "admin" } })
  })
  afterAll(async () => {
    for (const id of [orgId, otherOrgId]) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: id } })
      await prisma.orgLog.deleteMany({ where: { organizationId: id } })
      await prisma.adminUser.deleteMany({ where: { organizationId: id } })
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

  /** The outcome emails queued for a proposal, « kind:audience », sorted. */
  const mails = async (handoverId: string) => (await prisma.notificationOutbox.findMany({
    where: { dedupeKey: { contains: `:${handoverId}:`, not: { startsWith: "series_handover_offer:" } } }, select: { dedupeKey: true },
  })).map((m) => m.dedupeKey!.replace(`:${handoverId}:`, ":").replace(/:[^:]*@[^:]*$/, ":organiser")).sort()

  const propose = async (s: Awaited<ReturnType<typeof setup>>, email: string) => {
    const out = await proposeHandover({ volunteerId: s.holder.id, eventId: s.event.id, seriesId: s.series.id, email, now: NOW })
    if (out.kind !== "proposed") throw new Error(`not proposed: ${out.kind}`)
    return out
  }
  // The convention is asked by default: ticked here, as the page does.
  const accept = async (token: string, typed?: { firstName: string; lastName: string; phone?: string }) => {
    const profile = { ...typed, conventionAccepted: true }
    const preview = await previewHandover({ token, profile, now: NOW })
    if (preview.kind !== "preview") return preview
    return acceptHandover({ token, termsHash: preview.termsHash, profile, now: NOW })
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
    expect(await previewHandover({ token, now: NOW })).toMatchObject({ kind: "needs_profile", needs: { name: true, phone: false, birthDate: null, questions: [], convention: false }, errors: [] })
    expect(await previewHandover({ token, profile: { firstName: " " }, now: NOW })).toMatchObject({ kind: "needs_profile", errors: [{ field: "firstName" }, { field: "lastName" }] })
    const preview = await previewHandover({ token, profile: { firstName: "Léa", lastName: "Morand" }, now: NOW })
    expect(preview).toMatchObject({ kind: "preview", needsApproval: false, days: { transfer: TUESDAYS } })
    // The trial's record and cancellations were rolled back.
    expect(await prisma.volunteer.count({ where: { organizationId: orgId, email: address } })).toBe(0)
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)

    // A phone typed though none is asked, and far too long: never written.
    const out = await accept(token, { firstName: "Léa", lastName: "Morand", phone: "0".repeat(500) })
    expect(out.kind).toBe("applied")
    if (out.kind !== "applied") throw new Error("not applied")
    // The page never gets a personal token: the link may have been forwarded.
    expect(out).not.toHaveProperty("personalToken")
    expect(await prisma.volunteer.findFirstOrThrow({ where: { organizationId: orgId, email: address }, select: { phone: true } })).toEqual({ phone: null })
    expect(await prisma.volunteer.findFirstOrThrow({ where: { organizationId: orgId, email: address } })).toMatchObject({ firstName: "Léa", lastName: "Morand" })
  })

  it("asks what the sign-up asks: phone, birth date, unanswered questions, convention; writes them only once accepted", async () => {
    const s = await setup()
    await prisma.event.update({ where: { id: s.event.id }, data: { requirePhone: true } })
    await prisma.organization.update({ where: { id: orgId }, data: { volunteerConventionEnabled: true } })
    await prisma.shift.updateMany({ where: { eventId: s.event.id }, data: { minAge: 16 } })
    const tshirt = await prisma.eventQuestion.create({ data: { eventId: s.event.id, label: "Taille de t-shirt", type: "single", options: ["S", "M", "L"], required: true } })
    const diet = await prisma.eventQuestion.create({ data: { eventId: s.event.id, label: "Régime", type: "text", options: [], required: false, position: 1 } })
    try {
      const sofia = await member(orgId, "Sofia", "Rossi")
      await prisma.questionAnswer.create({ data: { questionId: diet.id, eventId: s.event.id, volunteerId: sofia.id, values: ["Végétarien"] } })
      const { token } = await propose(s, sofia.email!)
      const asked = await previewHandover({ token, now: NOW })
      expect(asked).toMatchObject({ kind: "needs_profile", needs: { name: false, phone: true, birthDate: [{ roleName: "Bar", minAge: 16 }], convention: true }, errors: [] })
      // Only the unanswered question is asked; the stored answer is never shown.
      expect(asked.kind === "needs_profile" && asked.needs.questions.map((q) => q.id)).toEqual([tshirt.id])

      const wrong = await previewHandover({ token, profile: { phone: "079 555 12 34", birthDate: "2020-01-01", answers: { [tshirt.id]: "XXL" }, conventionAccepted: true }, now: NOW })
      expect(wrong).toMatchObject({ kind: "needs_profile", errors: [{ questionId: tshirt.id }] })
      const profile = { phone: "079 555 12 34", birthDate: "1990-04-02", answers: { [tshirt.id]: "M", [diet.id]: "Sans gluten" }, conventionAccepted: true }
      const preview = await previewHandover({ token, profile, now: NOW })
      if (preview.kind !== "preview") throw new Error(`no preview: ${preview.kind}`)
      // A preview writes nothing.
      expect(await prisma.volunteer.findUniqueOrThrow({ where: { id: sofia.id }, select: { phone: true, birthDate: true } })).toEqual({ phone: null, birthDate: null })
      expect(await acceptHandover({ token, termsHash: preview.termsHash, profile: { ...profile, conventionAccepted: false }, now: NOW })).toMatchObject({ kind: "needs_profile", errors: [{ field: "convention" }] })

      const out = await acceptHandover({ token, termsHash: preview.termsHash, profile, now: NOW })
      expect(out.kind).toBe("applied")
      expect(await prisma.volunteer.findUniqueOrThrow({ where: { id: sofia.id }, select: { phone: true, birthDate: true } })).toEqual({ phone: "079 555 12 34", birthDate: new Date("1990-04-02") })
      const answers = await prisma.questionAnswer.findMany({ where: { volunteerId: sofia.id }, select: { questionId: true, values: true } })
      expect(new Map(answers.map((a) => [a.questionId, a.values]))).toEqual(new Map([[tshirt.id, ["M"]], [diet.id, ["Végétarien"]]]))
      const series = await prisma.registrationSeries.findFirstOrThrow({ where: { volunteerId: sofia.id }, select: { charterAcceptedHash: true } })
      expect(series.charterAcceptedHash).toMatch(/^[0-9a-f]{64}$/)
      expect(await prisma.charterVersion.count({ where: { organizationId: orgId, hash: series.charterAcceptedHash! } })).toBe(1)
    } finally {
      await prisma.organization.update({ where: { id: orgId }, data: { volunteerConventionEnabled: false } })
    }
  })

  it("refuses a person too young for the poste, once their birth date is given", async () => {
    const s = await setup()
    await prisma.shift.updateMany({ where: { eventId: s.event.id }, data: { minAge: 18 } })
    const young = await member(orgId, "Noé", "Favre")
    const { token } = await propose(s, young.email!)
    expect(await previewHandover({ token, profile: { birthDate: "2015-06-01" }, now: NOW })).toMatchObject({ kind: "refused", reason: "minimum_age" })
    expect(await prisma.volunteer.findUniqueOrThrow({ where: { id: young.id }, select: { birthDate: true } })).toEqual({ birthDate: null })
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
    const out = await acceptHandover({ token, termsHash: preview.termsHash, now: NOW })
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
    // Waiting: both people and each organiser; done: both people.
    expect(await mails(id)).toEqual(["series_handover_approval_needed:organiser", "series_handover_done:holder", "series_handover_done:recipient", "series_handover_pending:holder", "series_handover_pending:recipient"])
  })

  it("emails both people and ends nothing more when an organiser declines", async () => {
    const s = await setup({ approval: true })
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, id } = await propose(s, sofia.email!)
    await accept(token)
    expect(await decideHandover({ organizationId: orgId, eventId: s.event.id, handoverId: id, approve: false, adminId: "adm-1", now: NOW })).toEqual({ kind: "declined" })
    expect((await mails(id)).filter((m) => m.startsWith("series_handover_ended"))).toEqual(["series_handover_ended:holder", "series_handover_ended:recipient"])
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)
  })

  it("applies a late decision when the series only moved as a weekly series does (Codex option B)", async () => {
    // Deadline of 2 days: on 1 March every date can pass; by 3 March the 4 March one is the holder's.
    const s = await setup({ approval: true, deadlineDays: 2 })
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, id } = await propose(s, sofia.email!)
    expect(await accept(token)).toMatchObject({ kind: "approval", days: { transfer: TUESDAYS } })
    // Meanwhile the window opened 25 March and the holder's series took it.
    const shift = await prisma.shift.create({ data: { eventId: s.event.id, recurrenceId: s.rule.id, roleName: "Bar", label: "Bar", date: new Date("2031-03-25"), startTime: "18:00", endTime: "22:00", capacity: 1 } })
    await prisma.registration.create({ data: { eventId: s.event.id, shiftId: shift.id, volunteerId: s.holder.id, status: "active", seriesId: s.series.id, source: "public_form", ...registrationToken.data(generateToken()) } })
    const later = new Date("2031-03-03T08:00:00Z")
    const out = await decideHandover({ organizationId: orgId, eventId: s.event.id, handoverId: id, approve: true, adminId: "adm-1", now: later })
    expect(out).toMatchObject({ kind: "applied", days: { transfer: ["2031-03-11", "2031-03-18", "2031-03-25"], kept: ["2031-03-04"] } })
  })

  it("asks again rather than applying when an agreed date was cancelled meanwhile", async () => {
    const s = await setup({ approval: true })
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, id } = await propose(s, sofia.email!)
    await accept(token)
    await prisma.registration.update({ where: { id: s.regs[1].id }, data: { status: "cancelled" } })
    expect(await decideHandover({ organizationId: orgId, eventId: s.event.id, handoverId: id, approve: true, adminId: "adm-1", now: NOW })).toMatchObject({ kind: "refused", reason: "closed" })
    expect(await prisma.seriesHandover.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "impossible" })
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(2)
  })

  it("refuses a decision when an agreed date got other hours the same day", async () => {
    const s = await setup({ approval: true })
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, id } = await propose(s, sofia.email!)
    await accept(token)
    await prisma.shift.update({ where: { id: s.regs[1].shiftId }, data: { startTime: "19:00" } })
    expect(await decideHandover({ organizationId: orgId, eventId: s.event.id, handoverId: id, approve: true, adminId: "adm-1", now: NOW })).toMatchObject({ kind: "refused", reason: "closed" })
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)
  })

  it("lists the event's handovers for its organisers, what a decision would pass now, and nothing to another organisation", async () => {
    const s = await setup({ approval: true, deadlineDays: 2 })
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, id } = await propose(s, sofia.email!)
    await accept(token)
    const later = new Date("2031-03-03T08:00:00Z")
    const list = await loadOrganiserHandovers(getOrgClient(orgId), s.event.id, later)
    expect(list).toEqual([expect.objectContaining({
      id, status: "approval", holderName: `${s.holder.firstName} ${s.holder.lastName}`, recipientName: `${sofia.firstName} ${sofia.lastName}`,
      roleName: "Bar", startTime: "18:00", endTime: "22:00",
      transfer: ["2031-03-11", "2031-03-18"], keptDuringWait: ["2031-03-04"], lastDay: "2031-03-15",
    })])
    expect(await loadOrganiserHandovers(getOrgClient(otherOrgId), s.event.id, later)).toBeNull()
    // Once applied, it moves to the ended ones.
    await decideHandover({ organizationId: orgId, eventId: s.event.id, handoverId: id, approve: true, adminId: "adm-1", now: later })
    expect(await loadOrganiserHandovers(getOrgClient(orgId), s.event.id, later)).toEqual([expect.objectContaining({ id, status: "applied", endedDay: "2031-03-03" })])
  })

  it("ends an approval no organiser decided on within two weeks, and tells both people", async () => {
    const s = await setup({ approval: true })
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, id } = await propose(s, sofia.email!)
    await accept(token)
    // Other tests' proposals may expire too: this one is read by its own status.
    await expireHandovers(new Date(NOW.getTime() + 13 * 24 * 3600_000))
    expect((await prisma.seriesHandover.findUniqueOrThrow({ where: { id } })).status).toBe("approval")
    await expireHandovers(new Date(NOW.getTime() + 15 * 24 * 3600_000))
    expect(await prisma.seriesHandover.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "expired", endReason: "approval_expired" })
    expect((await mails(id)).filter((m) => m.startsWith("series_handover_ended"))).toEqual(["series_handover_ended:holder", "series_handover_ended:recipient"])
    expect(await prisma.registration.count({ where: { seriesId: s.series.id, status: "active" } })).toBe(3)
  })

  it("writes one entry on each member's activity, and the person's email carries their own page", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    const { token, id } = await propose(s, sofia.email!)
    const out = await accept(token)
    if (out.kind !== "applied") throw new Error("not applied")
    expect(out).not.toHaveProperty("personalToken")
    const logs = await prisma.orgLog.findMany({ where: { organizationId: orgId, action: { startsWith: "member.series_handover" }, entityId: { in: [s.holder.id, sofia.id] } }, select: { action: true, entityId: true, actorId: true, changes: true } })
    expect(logs.map((l) => [l.action, l.entityId]).sort()).toEqual([["member.series_handover_given", s.holder.id], ["member.series_handover_received", sofia.id]].sort())
    expect(logs[0].changes).toEqual({ event: { from: null, to: s.event.id }, dates: { from: null, to: 3 } })
    // Their own page travels only in the email to their address: one of their new registrations.
    const done = await prisma.notificationOutbox.findFirstOrThrow({ where: { dedupeKey: `series_handover_done:${id}:recipient` }, select: { payload: true } })
    // Opened as the queue does: CI stores payloads encrypted (TOKEN_ENCRYPTION_KEY).
    const editToken = (openPayload(done.payload).data as { editToken: string }).editToken
    const mine = await prisma.registration.findFirstOrThrow({ where: registrationToken.where(editToken), select: { volunteerId: true, seriesId: true } })
    expect(mine).toEqual({ volunteerId: sofia.id, seriesId: out.newSeriesId })
  })

  it("shows the offer when the link is opened, writing nothing, then says what became of it", async () => {
    const s = await setup({ approval: true })
    const address = `${tag}-offer-${++n}@example.org`
    const { token, id } = await propose(s, address)
    const offer = await loadHandoverOffer({ token, now: NOW })
    expect(offer).toMatchObject({
      kind: "offer", holderName: expect.stringMatching(/^Thomas Weber/), eventTitle: "Bar du vendredi", roleName: "Bar", startTime: "18:00", endTime: "22:00",
      days: { transfer: TUESDAYS, kept: [], dropped: [] }, needs: { name: true, convention: false }, convention: null, approval: true,
    })
    expect(await prisma.volunteer.count({ where: { organizationId: orgId, email: address } })).toBe(0)
    expect(await loadHandoverOffer({ token: "pas-un-lien", now: NOW })).toEqual({ kind: "gone" })
    expect(await loadHandoverOffer({ token, now: new Date(NOW.getTime() + 8 * 24 * 3600_000) })).toEqual({ kind: "gone" })
    await accept(token, { firstName: "Léa", lastName: "Morand" })
    expect(await loadHandoverOffer({ token, now: NOW })).toEqual({ kind: "waiting" })
    await decideHandover({ organizationId: orgId, eventId: s.event.id, handoverId: id, approve: true, adminId: "adm-1", now: NOW })
    expect(await loadHandoverOffer({ token, now: NOW })).toEqual({ kind: "applied" })
  })

  it("lets the holder withdraw, the person refuse, and ends unanswered proposals", async () => {
    const s = await setup()
    const sofia = await member(orgId, "Sofia", "Rossi")
    const first = await propose(s, sofia.email!)
    // One live proposal per series.
    expect((await proposeHandover({ volunteerId: s.holder.id, eventId: s.event.id, seriesId: s.series.id, email: "x@example.org", now: NOW })).kind).toBe("exists")
    expect(await withdrawHandover({ volunteerId: s.holder.id, eventId: s.event.id, handoverId: first.id, now: NOW })).toBe(true)
    expect(await previewHandover({ token: first.token, now: NOW })).toEqual({ kind: "gone" })
    // Each ending is told to whoever did not end it.
    expect(await mails(first.id)).toEqual(["series_handover_ended:recipient"])

    const second = await propose(s, sofia.email!)
    expect(await refuseHandover({ token: second.token, now: NOW })).toBe(true)
    expect(await accept(second.token)).toEqual({ kind: "gone" })
    expect(await mails(second.id)).toEqual(["series_handover_ended:holder"])

    const third = await propose(s, sofia.email!)
    expect(await expireHandovers(new Date(NOW.getTime() + 8 * 24 * 3600_000))).toBeGreaterThanOrEqual(1)
    expect((await prisma.seriesHandover.findUniqueOrThrow({ where: { id: third.id } })).status).toBe("expired")
    expect(await mails(third.id)).toEqual(["series_handover_ended:holder"])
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
    expect(await acceptHandover({ token, termsHash: "x", now: NOW })).toEqual({ kind: "gone" })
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

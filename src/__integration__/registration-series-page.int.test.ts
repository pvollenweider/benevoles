// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest"

/**
 * The series of dates from the personal page against a real Postgres (#1921): the preview writes
 * nothing, the sign-up produces the open dates and keeps one series per slot, a registration of
 * another person or event opens nothing, and the stop cancels the dates ahead, leaving a date past
 * its deadline.
 */

vi.mock("@/lib/notifications/channels/email", () => ({ emailChannel: { send: vi.fn().mockResolvedValue({ ok: true }) } }))
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
vi.mock("@/lib/notifications/outbox", async (orig) => ({
  ...(await orig<typeof import("@/lib/notifications/outbox")>()),
  deliverAfterResponse: vi.fn(),
}))

import { prisma } from "@/lib/prisma"
import { POST as seriesPost } from "@/app/api/public/registrations/[token]/series/route"
import { POST as stopPost } from "@/app/api/public/registrations/[token]/series/[id]/stop/route"
import { GET as pageGet } from "@/app/api/public/registrations/[token]/route"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"

const url = process.env.DATABASE_URL
const tag = `int-series-page-${Date.now()}`

describe.skipIf(!url)("series from the personal page (#1921)", () => {
  let orgId = ""
  let n = 0

  beforeAll(async () => {
    orgId = (await prisma.organization.create({
      data: { name: `Asso ${tag}`, slug: tag, timeZone: "Europe/Zurich", publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() },
    })).id
  })
  afterAll(async () => {
    if (orgId) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.deleteMany({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  // Tuesdays from next week on, far enough for no deadline to apply, unless asked.
  const tuesday = (weeksAhead: number) => {
    const d = new Date()
    d.setUTCHours(0, 0, 0, 0)
    d.setUTCDate(d.getUTCDate() + ((2 - d.getUTCDay() + 7) % 7 || 7) + 7 * weeksAhead)
    return d
  }

  async function setup(opts: { capacity?: number; cancelDeadlineDays?: number; cancelDeadlineHours?: number } = {}) {
    const event = await prisma.event.create({
      data: {
        organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published",
        startDate: tuesday(0), endDate: tuesday(10), cancelDeadlineDays: opts.cancelDeadlineDays ?? null, cancelDeadlineHours: opts.cancelDeadlineHours ?? null,
      },
    })
    const rule = await prisma.shiftRecurrence.create({
      data: {
        eventId: event.id, roleName: "Caisse", label: "Caisse mardi", weekdays: [2], startTime: "17:00", endTime: "20:00", slotMinutes: 180,
        capacity: opts.capacity ?? 2, fromDate: tuesday(0), untilDate: tuesday(4),
      },
    })
    const shifts = []
    for (let w = 0; w <= 4; w++) {
      shifts.push(await prisma.shift.create({
        data: { eventId: event.id, recurrenceId: rule.id, roleName: "Caisse", label: "Caisse mardi", date: tuesday(w), startTime: "17:00", endTime: "20:00", capacity: opts.capacity ?? 2 },
      }))
    }
    const claire = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Claire", lastName: `Martin ${n}`, email: `${tag}-${n}@example.org` } })
    const token = generateToken()
    const first = await prisma.registration.create({
      data: { eventId: event.id, shiftId: shifts[0].id, volunteerId: claire.id, status: "active", source: "public_form", charterAcceptedHash: "c".repeat(64), charterAcceptedAt: new Date(), ...registrationToken.data(token) },
    })
    return { event, rule, shifts, claire, token, first }
  }

  const call = (token: string, body: unknown) => seriesPost(new Request("http://localhost/x", {
    method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `${tag}-ip` }, body: JSON.stringify(body),
  }), { params: Promise.resolve({ token }) })

  it("previews without writing, then signs up and produces the open dates with the same consent", async () => {
    const { token, first, claire } = await setup()
    const preview = await call(token, { registrationId: first.id, preview: true })
    expect(preview.status).toBe(200)
    expect((await preview.json()).preview).toEqual({ laterFrom: null, total: 5, free: 4, waiting: 0, full: 0, mine: 1 })
    expect(await prisma.registrationSeries.count({ where: { volunteerId: claire.id } })).toBe(0)

    const res = await call(token, { registrationId: first.id })
    expect(res.status).toBe(201)
    expect((await res.json()).produced).toEqual({ registered: 5, waiting: 0, requested: 0, refused: 0 })
    const regs = await prisma.registration.findMany({ where: { volunteerId: claire.id, status: "active" }, select: { seriesId: true, charterAcceptedHash: true } })
    expect(regs).toHaveLength(5)
    expect(regs.every((r) => r.seriesId && r.charterAcceptedHash === "c".repeat(64))).toBe(true)
    // Shown on the page now: nothing left to tell by email.
    expect(await prisma.registrationSeriesDate.count({ where: { series: { volunteerId: claire.id }, notifiedAt: null } })).toBe(0)

    // A second click: one series is enough.
    expect((await call(token, { registrationId: first.id })).status).toBe(409)

    const page = await (await pageGet(new Request("http://localhost/x"), { params: Promise.resolve({ token }) })).json()
    expect(page.series).toHaveLength(1)
    expect(page.series[0].dates).toHaveLength(5)
    expect(page.seriesOffers).toEqual([])
  })

  it("offers the series on the next date it can start from, until the rule's end", async () => {
    const { token, first } = await setup()
    const page = await (await pageGet(new Request("http://localhost/x"), { params: Promise.resolve({ token }) })).json()
    expect(page.seriesOffers).toEqual([expect.objectContaining({ registrationId: first.id, roleName: "Caisse", startTime: "17:00", endTime: "20:00" })])
  })

  it("stops at the chosen end, and refuses an end outside the rule", async () => {
    const { token, first, claire } = await setup()
    const until = tuesday(2).toISOString().slice(0, 10)
    expect((await call(token, { registrationId: first.id, untilDay: tuesday(9).toISOString().slice(0, 10) })).status).toBe(400)
    expect((await call(token, { registrationId: first.id, untilDay: until })).status).toBe(201)
    expect(await prisma.registration.count({ where: { volunteerId: claire.id } })).toBe(3)
  })

  it("opens nothing from a registration of another person or another event", async () => {
    const a = await setup()
    const b = await setup()
    expect((await call(a.token, { registrationId: b.first.id, preview: true })).status).toBe(404)
    expect((await call(a.token, { registrationId: b.first.id })).status).toBe(404)
    expect(await prisma.registrationSeries.count({ where: { volunteerId: { in: [a.claire.id, b.claire.id] } } })).toBe(0)
  })

  it("stops the series and cancels the dates ahead, leaving the one past its deadline", async () => {
    // A deadline one day past next Tuesday's start, counted from now: that place can no longer be
    // cancelled online, the one a week later still can, whatever the day and hour the test runs.
    const startsIn = (Date.UTC(tuesday(0).getUTCFullYear(), tuesday(0).getUTCMonth(), tuesday(0).getUTCDate(), 16) - Date.now()) / 3_600_000
    const { token, first, claire } = await setup({ cancelDeadlineHours: Math.ceil(startsIn) + 24 })
    const created = await (await call(token, { registrationId: first.id })).json()
    const res = await stopPost(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ token, id: created.seriesId }) })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.kept).toEqual([tuesday(0).toISOString().slice(0, 10)])
    expect(body.cancelled).toBe(4)
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: created.seriesId } })).status).toBe("stopped")
    expect(await prisma.registration.count({ where: { volunteerId: claire.id, status: "active" } })).toBe(1)

    const again = await stopPost(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ token, id: created.seriesId }) })
    expect(again.status).toBe(404)
  })
})

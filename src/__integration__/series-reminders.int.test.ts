// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from "vitest"

/**
 * Reminders fitted to regular activities (#1933) against a real Postgres: a date held through a
 * series gets no per-date reminder by default, on both paths (the legacy windows of the cron and the
 * event's own rules); « la veille » keeps only the reminder of the day before; a choice changed after
 * a reminder was queued cancels it at delivery; a person changes only the choice of their own series.
 */

vi.mock("@/lib/env", () => ({ env: { CRON_SECRET: "s3cret" } }))
vi.mock("@/lib/job-runs", () => ({ recordJobRun: async (_job: string, fn: () => Promise<unknown>) => fn() }))
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock("@/lib/report-error", () => ({ reportError: () => () => {} }))
vi.mock("@/lib/push", () => ({ sendPushToVolunteer: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/lib/registration-series-job", () => ({ runSeriesPasses: vi.fn().mockResolvedValue(null) }))

const sendNotificationMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/notifications", () => ({ sendNotification: sendNotificationMock }))

import { prisma } from "@/lib/prisma"
import { registrationToken } from "@/lib/token-vault"
import { queueCustomRuleReminders } from "@/lib/reminder-rules-server"
import { resolveCustomRuleReminder } from "@/lib/reminder-occurrence-delivery"
import { setSeriesReminder } from "@/lib/registration-series-page"
import { SERIES_QUIET_REASON } from "@/lib/series-reminders"
import type { NotificationPayload } from "@/lib/notifications/types"

const url = process.env.DATABASE_URL
const tag = `int-series-reminders-${Date.now()}`
const DAY = new Date("2030-06-01T00:00:00Z")
// The shift starts at 10:00 UTC on 1 June: 24 h before is the J-1 window, 2 h before the day-of one.
const EVE = new Date("2030-05-31T10:00:00Z")
const MORNING = new Date("2030-06-01T08:00:00Z")

function post() {
  return new Request("http://localhost/api/cron/reminders", { method: "POST", headers: { authorization: "Bearer s3cret" } })
}

describe.skipIf(!url)("series reminders on Postgres (#1933)", () => {
  let orgId = ""
  let n = 0

  beforeAll(async () => {
    orgId = (await prisma.organization.create({
      data: { name: `Asso ${tag}`, slug: tag, timeZone: "UTC", publicationApprovedAt: new Date(), outboundEmailApprovedAt: new Date() },
    })).id
  })
  afterAll(async () => {
    await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
    await prisma.organization.deleteMany({ where: { id: orgId } })
    await prisma.$disconnect()
  })
  beforeEach(() => {
    sendNotificationMock.mockReset()
    sendNotificationMock.mockResolvedValue({ ok: true })
  })
  afterEach(() => vi.useRealTimers())

  /** Nathalie holds the Saturday 10:00 slot through a series, on an event of its own. */
  async function setup(opts: { rules?: number[]; seriesDefault?: string } = {}) {
    const event = await prisma.event.create({
      data: {
        organizationId: orgId, slug: `${tag}-e${++n}`, title: "Épicerie", publicStatus: "published", remindersEnabled: true,
        startDate: DAY, endDate: DAY, ...(opts.seriesDefault ? { seriesReminderDefault: opts.seriesDefault } : {}),
      },
    })
    const shift = await prisma.shift.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse", date: DAY, startTime: "10:00", endTime: "13:00", capacity: 3 },
    })
    const nathalie = await prisma.volunteer.create({
      data: { organizationId: orgId, firstName: "Nathalie", lastName: `Girard ${n}`, email: `${tag}-${n}@example.org` },
    })
    const series = await prisma.registrationSeries.create({
      data: { eventId: event.id, volunteerId: nathalie.id, startTime: "10:00", fromDay: DAY },
    })
    const registration = await prisma.registration.create({
      data: {
        eventId: event.id, shiftId: shift.id, volunteerId: nathalie.id, status: "active", seriesId: series.id,
        createdAt: new Date("2030-05-01T00:00:00Z"), ...registrationToken.data(`${tag}-${n}`),
      },
    })
    const rules = []
    for (const [i, hours] of (opts.rules ?? []).entries()) {
      rules.push(await prisma.eventReminderRule.create({ data: { eventId: event.id, unit: "hours", value: hours, enabled: true, displayOrder: i } }))
    }
    return { event, shift, nathalie, series, registration, rules }
  }

  async function runCron(at: Date) {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(at)
    const { POST } = await import("@/app/api/cron/reminders/route")
    const res = await POST(post())
    vi.useRealTimers()
    return res.json()
  }

  const sentTo = (email: string) => sendNotificationMock.mock.calls.filter((c) => c[0].recipient.email === email).map((c) => c[0].kind)

  it("legacy windows: nothing for a quiet series, only J-1 once the person asks for the eve", async () => {
    const { nathalie, series, registration } = await setup()

    await runCron(EVE)
    expect(sentTo(nathalie.email!)).toEqual([])
    // Left unmarked: read again while the window lasts.
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: registration.id } })).reminderJ1Sent).toBeNull()

    await prisma.registrationSeries.update({ where: { id: series.id }, data: { reminderMode: "eve" } })
    await runCron(EVE)
    expect(sentTo(nathalie.email!)).toEqual(["reminder_j1"])

    sendNotificationMock.mockClear()
    await runCron(MORNING)
    expect(sentTo(nathalie.email!)).toEqual([])
  })

  it("legacy windows: the event's default « eve » applies when the person chose nothing", async () => {
    const { nathalie } = await setup({ seriesDefault: "eve" })
    await runCron(EVE)
    expect(sentTo(nathalie.email!)).toEqual(["reminder_j1"])
  })

  it("own rules: none queued for a quiet series, only the one closest to 24 h for the eve", async () => {
    const { event, series } = await setup({ rules: [24, 2] })
    const beforeStart = new Date("2030-06-01T09:00:00Z")

    await queueCustomRuleReminders(beforeStart)
    expect(await prisma.reminderOccurrence.count({ where: { eventId: event.id, status: "queued" } })).toBe(0)

    await prisma.registrationSeries.update({ where: { id: series.id }, data: { reminderMode: "eve" } })
    await queueCustomRuleReminders(beforeStart)
    const queued = await prisma.reminderOccurrence.findMany({ where: { eventId: event.id, status: "queued" }, include: { rule: true } })
    expect(queued.map((o) => o.rule.value)).toEqual([24])
  })

  it("own rules: a reminder queued before the person turned it off is cancelled at delivery", async () => {
    const { event, series } = await setup({ rules: [24], seriesDefault: "eve" })
    await queueCustomRuleReminders(new Date("2030-05-31T11:00:00Z"))
    const [occurrence] = await prisma.reminderOccurrence.findMany({ where: { eventId: event.id, status: "queued" } })
    expect(occurrence).toBeDefined()

    await prisma.registrationSeries.update({ where: { id: series.id }, data: { reminderMode: "none" } })
    const payload = { kind: "reminder_rule", recipient: { email: "x" }, data: { occurrenceId: occurrence.id } } as unknown as NotificationPayload
    expect(await resolveCustomRuleReminder(payload, new Date("2030-05-31T11:00:00Z"))).toEqual({ kind: "cancel", reason: SERIES_QUIET_REASON })
  })

  it("a person changes only their own live series", async () => {
    const mine = await setup()
    const other = await setup()
    const who = { volunteerId: mine.nathalie.id, eventId: mine.event.id }
    expect(await setSeriesReminder(who, other.series.id, "eve")).toBe(false)
    expect(await setSeriesReminder({ volunteerId: mine.nathalie.id, eventId: other.event.id }, mine.series.id, "eve")).toBe(false)
    expect(await setSeriesReminder(who, mine.series.id, "eve")).toBe(true)
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: mine.series.id } })).reminderMode).toBe("eve")
    expect((await prisma.registrationSeries.findUniqueOrThrow({ where: { id: other.series.id } })).reminderMode).toBeNull()

    await prisma.registrationSeries.update({ where: { id: mine.series.id }, data: { status: "stopped" } })
    expect(await setSeriesReminder(who, mine.series.id, "none")).toBe(false)
  })

  it("the database refuses an unknown mode", async () => {
    const { series, event } = await setup()
    await expect(prisma.registrationSeries.update({ where: { id: series.id }, data: { reminderMode: "weekly" } })).rejects.toThrow()
    await expect(prisma.event.update({ where: { id: event.id }, data: { seriesReminderDefault: "always" } })).rejects.toThrow()
  })
})

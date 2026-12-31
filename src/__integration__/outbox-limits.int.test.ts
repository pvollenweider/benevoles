import { describe, it, expect, vi, afterAll, afterEach } from "vitest"

/**
 * Sending limits (#810) on the outbox, against a real Postgres: only SMTP is mocked. An email over
 * a limit is held, not failed: it stays pending, its attempts count does not move, and it is
 * tried again once its window ends.
 */

const smtp = vi.hoisted(() => vi.fn())
vi.mock("@/lib/notifications/channels/email", () => ({ emailChannel: { send: smtp } }))
vi.mock("next/server", () => ({ after: vi.fn() }))

import { prisma } from "@/lib/prisma"
import { deliverOutbox, enqueueNotifications } from "@/lib/notifications/outbox"
import { loadLimitHits } from "@/lib/limit-hits-data"
import { textsOf } from "@/i18n/testing"

const tLog = textsOf("emailLog")
const tLimits = textsOf("operatorLimits")

const url = process.env.DATABASE_URL
const tag = `int-limits-${Date.now()}`

describe.skipIf(!url)("outbox and sending limits on Postgres (#810)", () => {
  const rowIds: string[] = []
  let orgId = ""

  afterEach(() => {
    delete process.env.EMAIL_LIMIT_ORG_PER_MINUTE
  })

  afterAll(async () => {
    await prisma.notificationOutbox.deleteMany({ where: { id: { in: rowIds } } })
    if (orgId) await prisma.emailLimitHit.deleteMany({ where: { organizationId: orgId } })
    if (orgId) await prisma.organization.deleteMany({ where: { id: orgId } })
    await prisma.$disconnect()
  })

  it("holds the emails over the per-minute rate: pending, no attempt counted, retried after the window", async () => {
    smtp.mockReset().mockResolvedValue({ ok: true })
    orgId = (await prisma.organization.create({ data: { name: tag, slug: tag } })).id
    process.env.EMAIL_LIMIT_ORG_PER_MINUTE = "1"
    const ids = await enqueueNotifications([0, 1, 2].map((i) => ({ kind: "registration_confirmation" as const, recipient: { email: `${tag}-${i}@example.org` }, organizationId: orgId, data: { i } })))
    rowIds.push(...ids)

    const now = new Date()
    expect(await deliverOutbox({ ids, now })).toEqual({ sent: 1, retried: 0, failed: 0, cancelled: 0, held: 2 })
    expect(smtp).toHaveBeenCalledTimes(1)

    const held = await prisma.notificationOutbox.findMany({ where: { id: { in: ids }, status: "pending" } })
    expect(held).toHaveLength(2)
    expect(held.every((r) => r.attempts === 0 && r.claimedAt === null && r.nextAttemptAt.getTime() > now.getTime())).toBe(true)

    // Not due yet: nothing is sent, nothing is counted.
    expect(await deliverOutbox({ ids, now })).toEqual({ sent: 0, retried: 0, failed: 0, cancelled: 0, held: 0 })

    // #1100: the two held emails are recorded once, for the organisation, the limit and the hour;
    // the queue still holds them.
    expect(held.every((r) => r.lastHeldAt !== null)).toBe(true)
    const hits = await prisma.emailLimitHit.findMany({ where: { organizationId: orgId } })
    expect(hits).toMatchObject([{ limit: "org_per_minute", kind: "registration_confirmation", heldCount: 2, refusedCount: 0 }])
    let [view] = (await loadLimitHits(tLimits, tLog, { organizationId: orgId, now })).groups
    expect(view).toMatchObject({ key: orgId, stillHeld: 2, queueStatus: "2 emails retenus encore en attente" })

    // Held again within the same hour (a retry still over the limit): not counted twice.
    const retryAt = new Date(now.getTime() + 61_000)
    // (The limiter's windows run on real time, in memory under test: the minute is still full.)
    expect((await deliverOutbox({ ids, now: retryAt })).held).toBe(2)
    expect((await prisma.emailLimitHit.findMany({ where: { organizationId: orgId } }))[0].heldCount).toBe(2)

    // Once there is room they leave, and the queue no longer holds any.
    process.env.EMAIL_LIMIT_ORG_PER_MINUTE = "10"
    const later = new Date(Date.now() + 10 * 60_000)
    expect((await deliverOutbox({ ids, now: later })).sent).toBe(2)
    ;[view] = (await loadLimitHits(tLimits, tLog, { organizationId: orgId, now: later })).groups
    expect(view).toMatchObject({ stillHeld: 0, queueStatus: "Plus aucun email retenu en attente" })
  })

  it("counts one hit and keeps the reclaiming worker's markers when a stalled worker reaches the hold (#1139)", async () => {
    smtp.mockReset().mockResolvedValue({ ok: true })
    const raceOrg = await prisma.organization.create({ data: { name: `${tag}-race`, slug: `${tag}-race` } })
    const raceOrgId = raceOrg.id
    process.env.EMAIL_LIMIT_ORG_PER_MINUTE = "1"
    try {
      // Fill this minute's window with one email that goes: both deliveries below are held.
      const at = new Date()
      const [fillerId] = await enqueueNotifications([{
        kind: "registration_confirmation", recipient: { email: `${tag}-filler@example.org` }, organizationId: raceOrgId, data: {},
      }])
      rowIds.push(fillerId)
      // `nextAttemptAt` defaults to the database clock, which can be a few milliseconds after
      // this test's `at`: pin it, or `deliverOutbox({ now: at })` may not see the row at all.
      await prisma.notificationOutbox.update({ where: { id: fillerId }, data: { nextAttemptAt: at } })
      expect(await deliverOutbox({ ids: [fillerId], now: at })).toMatchObject({ sent: 1 })

      const [rowId] = await enqueueNotifications([{
        kind: "registration_confirmation", recipient: { email: `${tag}-race@example.org` }, organizationId: raceOrgId, data: {},
      }])
      rowIds.push(rowId)
      await prisma.notificationOutbox.update({ where: { id: rowId }, data: { nextAttemptAt: at } })

      // A claims first, stalls before its hold write. B reclaims the stale claim (past the
      // 15-minute timeout) and reaches the hold before A resumes.
      const aAt = new Date(at.getTime() + 1_000)
      const bAt = new Date(aAt.getTime() + 16 * 60_000)
      const original = prisma.$queryRaw.bind(prisma)
      let releaseA!: () => void
      let reachedA!: () => void
      const gate = new Promise<void>((resolve) => { releaseA = resolve })
      const reached = new Promise<void>((resolve) => { reachedA = resolve })
      const spy = vi.spyOn(prisma, "$queryRaw").mockImplementation((async (strings: TemplateStringsArray, ...values: unknown[]) => {
        if (values.includes(aAt.toISOString())) {
          reachedA()
          await gate
        }
        return (original as unknown as (s: TemplateStringsArray, ...v: unknown[]) => Promise<unknown>)(strings, ...values)
      }) as never)

      try {
        const runA = deliverOutbox({ ids: [rowId], now: aAt })
        await reached
        expect(await deliverOutbox({ ids: [rowId], now: bAt })).toMatchObject({ held: 1 })
        releaseA()
        // A lost its claim: it writes nothing and counts nothing.
        expect(await runA).toMatchObject({ held: 0 })
      } finally {
        releaseA()
        spy.mockRestore()
      }

      expect(await prisma.emailLimitHit.findMany({ where: { organizationId: raceOrgId, limit: "org_per_minute" } }))
        .toMatchObject([{ heldCount: 1, refusedCount: 0 }])
      const held = await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: rowId } })
      expect(held.status).toBe("pending")
      expect(held.claimedAt).toBeNull()
      // B's markers and deadline, not A's older ones.
      expect(held.firstHeldAt?.getTime()).toBe(bAt.getTime())
      expect(held.lastHeldAt?.getTime()).toBe(bAt.getTime())
      expect(held.nextAttemptAt.getTime()).toBe(held.deliveryNotBefore!.getTime())
    } finally {
      delete process.env.EMAIL_LIMIT_ORG_PER_MINUTE
      await prisma.emailLimitHit.deleteMany({ where: { organizationId: raceOrgId } })
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: raceOrgId } })
      await prisma.organization.deleteMany({ where: { id: raceOrgId } })
    }
  })

  // A space validated automatically and not yet reviewed by the operator: its bulk emails are
  // capped at 100 a day (the normal cap is 2000). The review lifts it at the next email, on the
  // same daily count.
  it("caps the bulk emails of an automatically validated space at 100 a day until it is reviewed", async () => {
    smtp.mockReset().mockResolvedValue({ ok: true })
    const approvedAt = new Date()
    const org = await prisma.organization.create({
      data: { name: `${tag}-auto`, slug: `${tag}-auto`, publicationApprovedAt: approvedAt, outboundEmailApprovedAt: approvedAt, autoApprovedAt: approvedAt },
    })
    try {
      const ids = await enqueueNotifications(Array.from({ length: 101 }, (_, i) => ({
        kind: "targeted_message" as const, recipient: { email: `${tag}-auto-${i}@example.org` }, organizationId: org.id, data: { i },
      })))
      const now = new Date()
      await prisma.notificationOutbox.updateMany({ where: { id: { in: ids } }, data: { nextAttemptAt: now } })
      expect(await deliverOutbox({ ids, now, limit: 200 })).toMatchObject({ sent: 100, held: 1, failed: 0, cancelled: 0 })
      expect(smtp).toHaveBeenCalledTimes(100)
      expect(await prisma.emailLimitHit.findMany({ where: { organizationId: org.id } }))
        .toMatchObject([{ limit: "org_bulk_per_day_unreviewed", kind: "targeted_message", heldCount: 1 }])

      // Reviewed: the normal cap applies to the next email, nothing restarted.
      await prisma.organization.update({ where: { id: org.id }, data: { autoApprovalReviewedAt: new Date() } })
      const later = new Date(Date.now() + 25 * 60 * 60_000)
      expect(await deliverOutbox({ ids, now: later, limit: 200 })).toMatchObject({ sent: 1, held: 0 })
      expect(smtp).toHaveBeenCalledTimes(101)
    } finally {
      await prisma.emailLimitHit.deleteMany({ where: { organizationId: org.id } })
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: org.id } })
      await prisma.organization.deleteMany({ where: { id: org.id } })
    }
  })

  it("never applies the reduced cap to a space validated by hand", async () => {
    smtp.mockReset().mockResolvedValue({ ok: true })
    const approvedAt = new Date()
    const org = await prisma.organization.create({
      data: { name: `${tag}-manual`, slug: `${tag}-manual`, publicationApprovedAt: approvedAt, outboundEmailApprovedAt: approvedAt },
    })
    try {
      const ids = await enqueueNotifications(Array.from({ length: 101 }, (_, i) => ({
        kind: "targeted_message" as const, recipient: { email: `${tag}-manual-${i}@example.org` }, organizationId: org.id, data: { i },
      })))
      const now = new Date()
      await prisma.notificationOutbox.updateMany({ where: { id: { in: ids } }, data: { nextAttemptAt: now } })
      expect(await deliverOutbox({ ids, now, limit: 200 })).toMatchObject({ sent: 101, held: 0 })
    } finally {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: org.id } })
      await prisma.organization.deleteMany({ where: { id: org.id } })
    }
  })
})

import { describe, it, expect, vi, afterAll } from "vitest"

/**
 * A large send (#1836) against a real Postgres: a thousand recipients are queued in a few
 * statements, well inside Prisma's default 5-second transaction, each email keeping its batch,
 * organisation and the volunteer's organisation link; a dedupe key already queued is skipped.
 */

vi.mock("next/server", () => ({ after: vi.fn() }))

import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { enqueueBatch, openPayload } from "@/lib/notifications/outbox"
import { orgLinkTokenOf, ORG_LINK_TOKEN_SELECT } from "@/lib/org-link"

const url = process.env.DATABASE_URL
const tag = `int-bulk-${Date.now()}`
const N = 1000

describe.skipIf(!url)("bulk send on Postgres (#1836)", () => {
  let orgId = ""
  afterAll(async () => {
    if (orgId) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.deleteMany({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  it("queues a thousand recipients quickly, with their links, and skips a dedupe key already queued", async () => {
    orgId = (await prisma.organization.create({ data: { name: tag, slug: tag } })).id
    const event = await prisma.event.create({ data: { organizationId: orgId, slug: "fete", title: "Fête", startDate: new Date("2026-12-01"), endDate: new Date("2026-12-01") } })
    await prisma.volunteer.createMany({ data: Array.from({ length: N }, (_, i) => ({ organizationId: orgId, firstName: "Léa", lastName: `Rochat ${i}`, email: `${tag}-${i}@example.org` })) })
    const vols = await prisma.volunteer.findMany({ where: { organizationId: orgId }, select: { id: true, email: true } })
    const payloads = (round: string) => vols.map((v) => ({
      kind: "targeted_message" as const,
      volunteerId: v.id,
      organizationId: orgId,
      recipient: { email: v.email! },
      data: { editToken: "event-token", subject: "Infos", organizationName: tag },
      dedupeKey: `message:${round}:${v.id}`,
    }))
    const db = getOrgClient(orgId)
    const send = (round: string) => db.$transaction((tx) => enqueueBatch(payloads(round), tx, { organizationId: orgId, batch: { kind: "scheduled_message", eventId: event.id, actorId: null } }))

    // First send: every volunteer gets their organisation link issued, one by one.
    const first = await send("a")
    expect(first).toHaveLength(N)

    // A later send, links already issued: well inside the default 5 s (about 0.2 s locally).
    const started = Date.now()
    const second = await send("b")
    expect(Date.now() - started).toBeLessThan(2500)
    expect(second).toHaveLength(N)

    // The same dedupe keys again: nothing new is queued, and no empty batch is kept.
    expect(await send("b")).toEqual([])
    expect(await prisma.notificationOutbox.count({ where: { organizationId: orgId } })).toBe(2 * N)
    expect(await prisma.sendBatch.count({ where: { organizationId: orgId } })).toBe(2)

    // Each row keeps its batch and organisation, and carries the volunteer's current link.
    const rows = await prisma.notificationOutbox.findMany({ where: { id: { in: second.slice(0, 20) } }, select: { payload: true, organizationId: true, sendBatchId: true } })
    const tokens = new Map((await prisma.volunteer.findMany({ where: { organizationId: orgId }, select: { id: true, ...ORG_LINK_TOKEN_SELECT } })).map((v) => [v.id, orgLinkTokenOf(v)]))
    for (const row of rows) {
      expect(row.organizationId).toBe(orgId)
      expect(row.sendBatchId).toBeTruthy()
      const payload = openPayload(row.payload)
      expect(payload.data.orgToken).toBe(tokens.get(payload.volunteerId!))
    }
  }, 120_000)
})

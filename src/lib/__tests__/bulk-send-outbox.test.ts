// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"

vi.mock("../prisma", () => ({ prisma: {} }))
vi.mock("../env", () => ({ env: {} }))
vi.mock("../notifications/index", () => ({ sendNotification: vi.fn() }))
vi.mock("next/server", () => ({ after: vi.fn() }))

import { enqueueNotifications } from "../notifications/outbox"
import { attachOrgLinks } from "../org-link-email"
import { orgLinkTokenData } from "../org-link"
import type { NotificationPayload } from "../notifications/types"

// A large send (#1836): outbox rows in one INSERT per thousand, existing links read in one query.
const payload = (i: number, over: Partial<NotificationPayload> = {}): NotificationPayload => ({
  kind: "targeted_message",
  volunteerId: `vol-${i}`,
  organizationId: "org-a",
  recipient: { email: `p${i}@example.org` },
  data: { editToken: "event-token", organizationName: "Club" },
  ...over,
})

describe("enqueueNotifications on a client with createManyAndReturn", () => {
  it("inserts every row in chunks of a thousand, skipping rows without an address", async () => {
    let n = 0
    const createManyAndReturn = vi.fn(async ({ data }: { data: unknown[] }) => data.map(() => ({ id: `row-${n++}` })))
    const create = vi.fn()
    const db = { notificationOutbox: { createManyAndReturn, create, createMany: vi.fn(), findUniqueOrThrow: vi.fn() } }
    const payloads = [
      ...Array.from({ length: 2500 }, (_, i) => payload(i, { kind: "member_invite", data: {} })),
      payload(9999, { kind: "member_invite", recipient: { email: " " }, data: {} }),
    ]
    const ids = await enqueueNotifications(payloads, db, { organizationId: "org-a" })
    expect(ids).toHaveLength(2500)
    expect(createManyAndReturn.mock.calls.map((c) => (c[0] as { data: unknown[] }).data.length)).toEqual([1000, 1000, 500])
    expect(createManyAndReturn.mock.calls[0][0]).toMatchObject({ skipDuplicates: true, select: { id: true } })
    expect(create).not.toHaveBeenCalled()
  })

  it("keeps the dedupe key on its row, so one already queued is skipped by the database", async () => {
    const createManyAndReturn = vi.fn(async () => [{ id: "only-new" }])
    const db = { notificationOutbox: { createManyAndReturn, create: vi.fn(), createMany: vi.fn(), findUniqueOrThrow: vi.fn() } }
    const ids = await enqueueNotifications([
      { ...payload(1, { kind: "member_invite", data: {} }), dedupeKey: "k1" },
      { ...payload(2, { kind: "member_invite", data: {} }), dedupeKey: "k2" },
    ], db, { organizationId: "org-a" })
    expect(ids).toEqual(["only-new"])
    const rows = (createManyAndReturn.mock.calls[0] as unknown as [{ data: { dedupeKey?: string; organizationId: string }[] }])[0].data
    expect(rows.map((r) => r.dedupeKey)).toEqual(["k1", "k2"])
    expect(rows.every((r) => r.organizationId === "org-a")).toBe(true)
  })
})

describe("attachOrgLinks reads the existing links in one query", () => {
  it("issues one by one only for the volunteers without a link", async () => {
    const withToken = (token: string) => ({ ...orgLinkTokenData(token), orgLinkTokenEnc: null, orgLinkTokenLegacy: token })
    const findMany = vi.fn(async () => [
      { id: "vol-1", ...withToken("tok-1") },
      { id: "vol-2", ...withToken("tok-2") },
      { id: "vol-3", orgLinkTokenHash: null, orgLinkTokenEnc: null, orgLinkTokenLegacy: null, orgLinkIssuedAt: null },
    ])
    const findFirst = vi.fn(async () => ({ orgLinkTokenHash: null, orgLinkTokenEnc: null, orgLinkTokenLegacy: null, orgLinkIssuedAt: null }))
    const updateMany = vi.fn(async () => ({ count: 1 }))
    const out = await attachOrgLinks([payload(1), payload(2), payload(3), payload(1, { data: { editToken: "other", organizationName: "Club" } })], { volunteer: { findMany, findFirst, updateMany } })

    expect(findMany).toHaveBeenCalledTimes(1)
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: "org-a", id: { in: ["vol-1", "vol-2", "vol-3"] } } }))
    // Only vol-3 had no link: read again and issued, one statement each.
    expect(findFirst).toHaveBeenCalledTimes(1)
    expect(updateMany).toHaveBeenCalledTimes(1)
    expect(out.map((p) => p.data.orgToken)).toEqual(["tok-1", "tok-2", expect.any(String), "tok-1"])
    expect(out[2].data.orgToken).not.toBe("tok-1")
  })
})

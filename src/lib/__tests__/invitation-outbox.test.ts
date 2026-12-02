// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"

// openPayload decrypts a stored payload; here a stored payload is the payload itself, and the
// marker "unreadable" stands for one that cannot be opened.
vi.mock("../notifications/outbox", () => ({
  openPayload: (stored: unknown) => {
    if (stored === "unreadable") throw new Error("cannot decrypt")
    return stored
  },
}))

import { lockSameEmails, outstandingInviteEmails } from "../invitation-outbox"
import { INVITE_EMAIL_KEY_PREFIX, OUTSTANDING_OUTBOX_STATUSES } from "../invitation-sending"

type Row = { dedupeKey: string | null; payload: unknown }

function outboxReader(rows: Row[]) {
  const findMany = vi.fn().mockResolvedValue(rows)
  return { tx: { notificationOutbox: { findMany } }, findMany }
}

const to = (email: string | undefined) => ({ recipient: { email } })

describe("outstandingInviteEmails", () => {
  it("does not query the outbox when there are no invites", async () => {
    const { tx, findMany } = outboxReader([])
    expect(await outstandingInviteEmails(tx, "org-1", new Map())).toEqual(new Set())
    expect(findMany).not.toHaveBeenCalled()
  })

  it("asks for the organisation's pending or sending invitation emails", async () => {
    const { tx, findMany } = outboxReader([])
    await outstandingInviteEmails(tx, "org-1", new Map([["inv-1", "a@example.org"]]))
    expect(findMany).toHaveBeenCalledWith({
      where: {
        organizationId: "org-1",
        status: { in: [...OUTSTANDING_OUTBOX_STATUSES] },
        dedupeKey: { startsWith: INVITE_EMAIL_KEY_PREFIX },
      },
      select: { dedupeKey: true, payload: true },
    })
  })

  it("counts an invite whose email is queued for its current address, ignoring case and spaces", async () => {
    const { tx } = outboxReader([{ dedupeKey: `${INVITE_EMAIL_KEY_PREFIX}inv-1`, payload: to(" A@Example.org ") }])
    const result = await outstandingInviteEmails(tx, "org-1", new Map([["inv-1", "a@example.org"]]))
    expect(result).toEqual(new Set(["inv-1"]))
  })

  it("does not count an email queued for an address the member no longer has", async () => {
    const { tx } = outboxReader([{ dedupeKey: `${INVITE_EMAIL_KEY_PREFIX}inv-1`, payload: to("old@example.org") }])
    const result = await outstandingInviteEmails(tx, "org-1", new Map([["inv-1", "new@example.org"]]))
    expect(result).toEqual(new Set())
  })

  it("counts a row whose payload cannot be opened, so no second copy is queued", async () => {
    const { tx } = outboxReader([{ dedupeKey: `${INVITE_EMAIL_KEY_PREFIX}inv-1`, payload: "unreadable" }])
    const result = await outstandingInviteEmails(tx, "org-1", new Map([["inv-1", "a@example.org"]]))
    expect(result).toEqual(new Set(["inv-1"]))
  })

  it("counts a row whose payload has no recipient address", async () => {
    const { tx } = outboxReader([{ dedupeKey: `${INVITE_EMAIL_KEY_PREFIX}inv-1`, payload: to(undefined) }])
    const result = await outstandingInviteEmails(tx, "org-1", new Map([["inv-1", "a@example.org"]]))
    expect(result).toEqual(new Set(["inv-1"]))
  })

  it("ignores rows for invites not asked about and rows without an invitation key", async () => {
    const { tx } = outboxReader([
      { dedupeKey: `${INVITE_EMAIL_KEY_PREFIX}inv-2`, payload: to("b@example.org") },
      { dedupeKey: "manual_reminder:event-1:inv-1", payload: to("a@example.org") },
      { dedupeKey: null, payload: to("a@example.org") },
    ])
    const result = await outstandingInviteEmails(tx, "org-1", new Map([["inv-1", "a@example.org"]]))
    expect(result).toEqual(new Set())
  })

  it("returns each invite once, whatever the number of its outstanding rows", async () => {
    const { tx } = outboxReader([
      { dedupeKey: `${INVITE_EMAIL_KEY_PREFIX}inv-1`, payload: to("a@example.org") },
      { dedupeKey: `${INVITE_EMAIL_KEY_PREFIX}inv-1:2`, payload: to("a@example.org") },
      { dedupeKey: `${INVITE_EMAIL_KEY_PREFIX}inv-3`, payload: to("c@example.org") },
    ])
    const current = new Map([
      ["inv-1", "a@example.org"],
      ["inv-3", "c@example.org"],
    ])
    expect(await outstandingInviteEmails(tx, "org-1", current)).toEqual(new Set(["inv-1", "inv-3"]))
  })
})

describe("lockSameEmails", () => {
  function locker() {
    const $executeRaw = vi.fn().mockResolvedValue(0)
    return { tx: { $executeRaw }, $executeRaw }
  }

  it("takes no lock for an empty list", async () => {
    const { tx, $executeRaw } = locker()
    await lockSameEmails(tx, [])
    expect($executeRaw).not.toHaveBeenCalled()
  })

  it("locks each key once, in sorted order, in a single statement", async () => {
    const { tx, $executeRaw } = locker()
    await lockSameEmails(tx, ["member_invite:b", "manual_reminder:e:1", "member_invite:b", "member_invite:a"])
    expect($executeRaw).toHaveBeenCalledTimes(1)
    const [strings, keys] = $executeRaw.mock.calls[0] ?? []
    expect(keys).toEqual(["manual_reminder:e:1", "member_invite:a", "member_invite:b"])
    expect((strings as string[]).join("?")).toContain("pg_advisory_xact_lock")
    expect((strings as string[]).join("?")).toContain("ORDER BY k")
  })

  it("does not reorder the caller's list", async () => {
    const { tx } = locker()
    const prefixes = ["member_invite:b", "member_invite:a"]
    await lockSameEmails(tx, prefixes)
    expect(prefixes).toEqual(["member_invite:b", "member_invite:a"])
  })
})

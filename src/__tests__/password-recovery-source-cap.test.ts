// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

// SEC-002: the per-recipient cap of a password reset is 5 per hour. Keyed on the address alone, one
// source could use all 5 on a known address and keep its owner from ever getting a link. One source
// now has a smaller share, taken first, so the owner keeps slots unless the caller has several networks.

const counts = vi.hoisted(() => new Map<string, number>())
const queryRaw = vi.hoisted(() => vi.fn())
const update = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({
  prisma: { async $transaction(fn: (tx: unknown) => unknown) { return fn({ $queryRaw: queryRaw, adminUser: { update } }) } },
}))
vi.mock("@/lib/notifications/outbox", () => ({
  enqueueNotifications: async (payloads: unknown[]) => payloads.map((_, i) => `row-${i}`),
  deliverAfterResponse: () => {},
}))

const account = { id: "a1", email: "admin@x.com", name: "A", organizationId: null, sessionVersion: 0, isActive: true }

describe("password recovery: one source cannot use up an address's budget (SEC-002)", () => {
  beforeEach(() => {
    counts.clear()
    update.mockReset()
    // The locked account row, then a conditional counter: refuses once `limit` is reached.
    queryRaw.mockReset().mockImplementation(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      if (strings.join("?").includes("FOR UPDATE")) return [{ email: values[0] === "a2" ? "other@x.com" : account.email, sessionVersion: 0, isActive: true }]
      const [key, , limit] = values as [string, number, number]
      const n = counts.get(key) ?? 0
      if (n >= limit) return []
      counts.set(key, n + 1)
      return [{ count: n + 1 }]
    })
  })

  it("a source gets its share of requests, then is refused without touching the address's budget", async () => {
    const { requestPasswordRecovery } = await import("@/lib/password-recovery")
    const { sendLimits, recipientWindowKey } = await import("@/lib/notifications/send-limits")
    const share = sendLimits().recipientPerSourcePerHour
    for (let i = 0; i < share; i++) expect((await requestPasswordRecovery(account, "203.0.113.7")).status).toBe("queued")
    expect(await requestPasswordRecovery(account, "203.0.113.7")).toEqual({ status: "over_source_cap" })
    expect(await requestPasswordRecovery(account, "203.0.113.7")).toEqual({ status: "over_source_cap" })
    // Refused before the address's own budget: only the allowed requests used its slots.
    expect(counts.get(recipientWindowKey(account.email, "password_reset"))).toBe(share)
    // Nothing was written for the refused ones.
    expect(update).toHaveBeenCalledTimes(share)
  })

  it("after one source used its share, the owner's own request still gets a link", async () => {
    const { requestPasswordRecovery } = await import("@/lib/password-recovery")
    const { sendLimits } = await import("@/lib/notifications/send-limits")
    const limits = sendLimits()
    for (let i = 0; i < limits.recipientPerHour + 3; i++) await requestPasswordRecovery(account, "198.51.100.9")
    expect(limits.recipientPerSourcePerHour).toBeLessThan(limits.recipientPerHour)
    const owner = await requestPasswordRecovery(account, "203.0.113.200")
    expect(owner.status).toBe("queued")
  })

  it("several sources still reach the address's own cap: the floor is not a lock", async () => {
    const { requestPasswordRecovery } = await import("@/lib/password-recovery")
    const { sendLimits } = await import("@/lib/notifications/send-limits")
    const cap = sendLimits().recipientPerHour
    const statuses: string[] = []
    for (let i = 0; i < cap + 2; i++) statuses.push((await requestPasswordRecovery(account, `192.0.2.${i}`)).status)
    expect(statuses.filter((s) => s === "queued")).toHaveLength(cap)
    expect(statuses.slice(cap)).toEqual(["over_cap", "over_cap"])
  })

  it("two addresses from one source have separate shares", async () => {
    const { requestPasswordRecovery } = await import("@/lib/password-recovery")
    const { sendLimits } = await import("@/lib/notifications/send-limits")
    const share = sendLimits().recipientPerSourcePerHour
    for (let i = 0; i < share; i++) await requestPasswordRecovery(account, "203.0.113.7")
    expect((await requestPasswordRecovery({ ...account, id: "a2", email: "other@x.com" }, "203.0.113.7")).status).toBe("queued")
  })
})

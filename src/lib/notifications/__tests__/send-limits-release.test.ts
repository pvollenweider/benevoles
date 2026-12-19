// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

// #1794: the windows an allowed email counted are given back when its send failed temporarily
// (nothing left, the outbox retries), never after a permanent refusal.

const channelSend = vi.hoisted(() => vi.fn())
const findUnique = vi.hoisted(() => vi.fn())
const release = vi.hoisted(() => vi.fn())
vi.mock("../channels/email", () => ({ emailChannel: { send: channelSend } }))
vi.mock("@/lib/prisma", () => ({ prisma: { organization: { findUnique } } }))
vi.mock("../send-limits", async (orig) => {
  const real = await orig<typeof import("../send-limits")>()
  return { ...real, takeSendAllowance: vi.fn(async () => ({ ok: true, taken: ["k1", "k2"] })), releaseSendAllowance: release }
})

import { memoryStore } from "@/lib/rate-limit"
import { sendNotification } from "../index"

const payload = { kind: "registration_confirmation" as const, recipient: { email: "lea@example.org" }, organizationId: null, data: {} }

describe("sendNotification gives back the sending limits of a send that left nothing (#1794)", () => {
  beforeEach(() => {
    channelSend.mockReset()
    release.mockReset()
  })

  it("gives them back after a temporary failure", async () => {
    channelSend.mockResolvedValue({ ok: false, reason: "failed_temporary" })
    expect(await sendNotification(payload)).toMatchObject({ ok: false })
    expect(release).toHaveBeenCalledWith(["k1", "k2"])
  })

  it("keeps them after a sent email or a permanent refusal", async () => {
    channelSend.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "rejected_permanent", permanent: true, recipientRejected: true })
    await sendNotification(payload)
    await sendNotification(payload)
    expect(release).not.toHaveBeenCalled()
  })
})

describe("releaseSendAllowance (#1794)", () => {
  it("gives one hit back to each window taken, never below zero", async () => {
    const { takeSendAllowance, releaseSendAllowance, DEFAULT_SEND_LIMITS } = await vi.importActual<typeof import("../send-limits")>("../send-limits")
    const store = memoryStore()
    const allowance = await takeSendAllowance("org-1", "registration_confirmation", { store, limits: DEFAULT_SEND_LIMITS })
    expect(allowance.ok && allowance.taken!.length).toBeGreaterThan(0)
    const keys = allowance.ok ? allowance.taken! : []
    expect((await store.peek(keys[0]))?.count).toBe(1)
    await releaseSendAllowance(keys, store)
    expect((await store.peek(keys[0]))?.count ?? 0).toBe(0)
    await releaseSendAllowance(keys, store)
    expect((await store.peek(keys[0]))?.count ?? 0).toBe(0)
    await releaseSendAllowance(undefined, store)
  })
})

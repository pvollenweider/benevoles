// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"

const signOut = vi.hoisted(() => vi.fn())
vi.mock("next-auth/react", () => ({ signOut }))

import { resetSignOutForTests, signOutOfAdmin } from "../admin/sign-out"

describe("signOutOfAdmin (Sentry 168462385)", () => {
  beforeEach(() => {
    signOut.mockReset()
    resetSignOutForTests()
  })

  it("signs out once, however many clicks arrive while it is under way", async () => {
    let finish: () => void = () => undefined
    signOut.mockReturnValue(new Promise<void>((resolve) => { finish = resolve }))
    const first = signOutOfAdmin()
    const second = signOutOfAdmin()
    expect(second).toBe(first)
    expect(signOut).toHaveBeenCalledOnce()
    expect(signOut).toHaveBeenCalledWith({ callbackUrl: "/admin/login" })
    finish()
    await expect(first).resolves.toBeUndefined()
  })

  it("accepts a signOut that gives back no promise (as test stubs do)", async () => {
    signOut.mockReturnValue(undefined)
    await expect(signOutOfAdmin()).resolves.toBeUndefined()
  })

  it("never leaves an unhandled rejection, and lets a failed sign-out be tried again", async () => {
    signOut.mockRejectedValueOnce(new TypeError("Load failed"))
    await expect(signOutOfAdmin()).resolves.toBeUndefined()
    signOut.mockResolvedValueOnce(undefined)
    await signOutOfAdmin()
    expect(signOut).toHaveBeenCalledTimes(2)
  })
})

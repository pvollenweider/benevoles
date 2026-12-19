// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

/**
 * One server render reads the session and the organisation's state once (#1842), however many
 * layouts and guards ask. React's `cache` gives that per request on the server; here it is
 * replaced by a plain memo for the duration of one simulated render.
 */

const { renderMemo } = vi.hoisted(() => {
  const memos = new Set<Map<string, unknown>>()
  return {
    renderMemo: {
      memos,
      cache: <A extends unknown[], R>(fn: (...args: A) => R) => {
        const memo = new Map<string, unknown>()
        memos.add(memo)
        return (...args: A): R => {
          const key = JSON.stringify(args)
          if (!memo.has(key)) memo.set(key, fn(...args))
          return memo.get(key) as R
        }
      },
      endRender: () => { for (const memo of memos) memo.clear() },
    },
  }
})
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: renderMemo.cache }))

const { authMock, orgFindUnique } = vi.hoisted(() => ({ authMock: vi.fn(), orgFindUnique: vi.fn() }))
vi.mock("@/auth", () => ({ auth: authMock }))
vi.mock("../prisma", () => ({ prisma: { organization: { findUnique: orgFindUnique } } }))
vi.mock("../prisma-org", () => ({ getOrgClient: (id: string) => ({ orgId: id }) }))
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock("next/navigation", () => ({ redirect: vi.fn() }))

import { getOrgContext, requireOrgSession } from "../auth-guard"

beforeEach(() => {
  renderMemo.endRender()
  authMock.mockReset().mockResolvedValue({ user: { id: "adm-1", role: "admin", organizationId: "org-1" } })
  orgFindUnique.mockReset().mockResolvedValue({ active: true })
})

describe("the session of one render (#1842)", () => {
  it("layout, metadata, event layout and page share one auth() and one organisation read", async () => {
    for (let i = 0; i < 4; i++) expect(await getOrgContext()).toMatchObject({ organizationId: "org-1" })
    expect(await requireOrgSession()).toMatchObject({ organizationId: "org-1" })
    expect(authMock).toHaveBeenCalledTimes(1)
    expect(orgFindUnique).toHaveBeenCalledTimes(1)
  })

  it("the next render reads them again: a revoked session or a disabled organisation is seen", async () => {
    await getOrgContext()
    renderMemo.endRender()
    orgFindUnique.mockResolvedValue({ active: false })
    expect(await getOrgContext()).toBeNull()
    expect(authMock).toHaveBeenCalledTimes(2)
    expect(orgFindUnique).toHaveBeenCalledTimes(2)
  })
})

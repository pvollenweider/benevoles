// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"
import { VOLUNTEER_ADMIN_SELECT } from "@/lib/admin-row-selects"

// Two organisers adding one address at the same moment: the second request passes the findFirst
// check and hits the unique key on create. It must answer the 409, not a 500.

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))

const orgLogCreate = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({ prisma: { orgLog: { create: orgLogCreate } } }))

function setup(findFirst: ReturnType<typeof vi.fn>, create: ReturnType<typeof vi.fn>) {
  requireOrgSessionMock.mockResolvedValue({
    db: { volunteer: { findFirst, create } },
    organizationId: "org-a",
    session: { user: { id: "admin-1" } },
  })
}

async function post(body: unknown) {
  const { POST } = await import("@/app/api/admin/members/route")
  return POST(
    new Request("http://localhost/api/admin/members", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  )
}

const body = { firstName: "Alice", lastName: "L", email: "A@x.com" }

describe("POST /api/admin/members: email already used", () => {
  beforeEach(() => vi.clearAllMocks())

  it("answers 409 when the address is already taken, without creating", async () => {
    const create = vi.fn()
    setup(vi.fn().mockResolvedValue({ id: "mem-2" }), create)
    const res = await post(body)
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe("Un membre avec cet email existe déjà.")
    expect(create).not.toHaveBeenCalled()
  })

  it("answers the same 409 when a concurrent create takes the address (unique violation)", async () => {
    const create = vi.fn().mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }))
    setup(vi.fn().mockResolvedValue(null), create)
    const res = await post(body)
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe("Un membre avec cet email existe déjà.")
  })

  it("still rethrows other database errors", async () => {
    const create = vi.fn().mockRejectedValue(new Error("connection lost"))
    setup(vi.fn().mockResolvedValue(null), create)
    await expect(post(body)).rejects.toThrow("connection lost")
  })

  it("creates the member when the address is free", async () => {
    const create = vi.fn().mockResolvedValue({ id: "mem-1", firstName: "Alice" })
    orgLogCreate.mockResolvedValue({ id: "log-1" })
    setup(vi.fn().mockResolvedValue(null), create)
    const res = await post(body)
    expect(res.status).toBe(201)
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ email: "a@x.com" }), select: VOLUNTEER_ADMIN_SELECT })
  })
})

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"
import fs from "node:fs"
import path from "node:path"
import { RESPONSE_FLOOR_MS } from "@/lib/response-floor"

// SEC-008: « forgot-password », « je n'ai plus mon lien » and « réactiver mon espace » answer the
// same JSON for a known and an unknown address. The known one writes to the database, so it used to
// answer measurably slower. Neither answers sooner than the floor now.

const findUnique = vi.hoisted(() => vi.fn())
const update = vi.hoisted(() => vi.fn())
const queryRaw = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({ prisma: { adminUser: { findUnique, update, updateMany: vi.fn() }, $queryRaw: queryRaw, async $transaction(fn: (tx: unknown) => unknown) { return fn({ adminUser: { update, findUnique } , $queryRaw: queryRaw }) } } }))
vi.mock("@/lib/notifications/outbox", () => ({
  enqueueNotifications: async (payloads: unknown[]) => payloads.map((_, i) => `row-${i}`),
  deliverAfterResponse: () => {},
}))

const post = (body: unknown) =>
  new Request("http://localhost/api/public/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `t-${Math.random()}` },
    body: JSON.stringify(body),
  })

const timed = async (run: () => Promise<Response>) => {
  const t0 = performance.now()
  const res = await run()
  return { res, ms: performance.now() - t0 }
}

describe("public forms that must not tell known addresses from unknown ones (SEC-008)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("forgot-password: a known and an unknown address both wait for the floor", async () => {
    const { POST } = await import("@/app/api/public/forgot-password/route")

    findUnique.mockResolvedValue(null)
    const unknown = await timed(() => POST(post({ email: "nobody@x.com" })))

    findUnique.mockResolvedValue({ id: "a1", email: "a@x.com", name: "A", isActive: true, sessionVersion: 0, organizationId: null })
    queryRaw.mockResolvedValueOnce([{ email: "a@x.com", sessionVersion: 0, isActive: true }]).mockResolvedValueOnce([{ count: 1 }]).mockResolvedValueOnce([{ count: 1 }])
    const known = await timed(() => POST(post({ email: "a@x.com" })))

    expect(await unknown.res.json()).toEqual({ ok: true })
    expect(await known.res.json()).toEqual({ ok: true })
    // The floor, with a margin for the timer's own rounding.
    expect(unknown.ms).toBeGreaterThanOrEqual(RESPONSE_FLOOR_MS - 5)
    expect(known.ms).toBeGreaterThanOrEqual(RESPONSE_FLOOR_MS - 5)
  })

  it("forgot-password: an invalid address is refused at once, not held", async () => {
    const { POST } = await import("@/app/api/public/forgot-password/route")
    const { res, ms } = await timed(() => POST(post({ email: "nope" })))
    expect(res.status).toBe(400)
    expect(ms).toBeLessThan(RESPONSE_FLOOR_MS / 2)
  })

  // The other two routes need their own database and mail doubles to run; a wrapper that is
  // dropped is what this guards, and each route has its own behaviour tests.
  it.each([
    "src/app/api/public/forgot-password/route.ts",
    "src/app/api/public/registrations/link/route.ts",
    "src/app/api/public/org-reactivation/request/route.ts",
  ])("%s answers through withResponseFloor", (file) => {
    const src = fs.readFileSync(path.join(__dirname, "..", "..", file), "utf-8")
    expect(src).toMatch(/export async function POST\(req: Request\) \{\s*(\/\/[^\n]*\n\s*)?return withResponseFloor\(/)
  })
})

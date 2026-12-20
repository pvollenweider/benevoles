// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"

// The liveness probe (#1870) answers without the database: a database outage must take pods out of
// the service (readiness), never restart them all (liveness).
const queryRaw = vi.hoisted(() => vi.fn(async () => { throw new Error("database unreachable") }))
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }))

describe("GET /api/health/live (#1870)", () => {
  it("answers 200 while the database is down, and never asks it", async () => {
    const { GET } = await import("@/app/api/health/live/route")
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(queryRaw).not.toHaveBeenCalled()
  })

  it("while the database is down, /api/health still answers 503 for Compose's health check", async () => {
    const { GET } = await import("@/app/api/health/route")
    expect((await GET()).status).toBe(503)
  })

  it("the proxy answers it during a freeze, like the other probes", async () => {
    const { HEALTH_PATHS, maintenanceAnswer } = await import("@/lib/maintenance")
    expect(HEALTH_PATHS).toContain("/api/health/live")
    expect(maintenanceAnswer({ pathname: "/api/health/live", method: "GET" }, { message: null, until: null }, Date.now()).status).toBe(200)
  })
})

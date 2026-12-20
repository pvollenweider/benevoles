// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"

// Two admin lists bounded (#1860): the events list counts registrations instead of loading them,
// and a member search answers its first 50 matches.
const m = vi.hoisted(() => ({ guard: vi.fn(), eventFindMany: vi.fn(), volunteerFindMany: vi.fn() }))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: m.guard }))

beforeEach(() => {
  vi.clearAllMocks()
  m.guard.mockResolvedValue({ db: { event: { findMany: m.eventFindMany }, volunteer: { findMany: m.volunteerFindMany } }, organizationId: "org-a", session: { user: { id: "adm-1" } } })
  m.volunteerFindMany.mockResolvedValue([])
})

describe("GET /api/admin/events (#1860)", () => {
  it("asks the database for counts, never the registration rows, and sums them", async () => {
    m.eventFindMany.mockResolvedValue([{
      id: "evt-1", slug: "fete", title: "Fête de Plainpalais", location: null, startDate: new Date("2027-06-12"), endDate: new Date("2027-06-13"), publicStatus: "published",
      shifts: [{ capacity: 4, _count: { registrations: 3 } }, { capacity: 6, _count: { registrations: 1 } }],
    }])
    const { GET } = await import("@/app/api/admin/events/route")
    const body = await (await GET()).json()
    expect(body[0]).toEqual(expect.objectContaining({ id: "evt-1", totalShifts: 2, totalCapacity: 10, totalRegistered: 4, spotsLeft: 6 }))
    const args = m.eventFindMany.mock.calls[0][0]
    expect(args.include).toBeUndefined()
    expect(args.select.shifts).toEqual({ select: { capacity: true, _count: { select: { registrations: { where: { status: "active" } } } } } })
  })
})

describe("GET /api/admin/members (#1860)", () => {
  const get = (query: string) => new Request(`http://localhost/api/admin/members${query}`)

  it("answers a search's first 50 matches", async () => {
    const { GET } = await import("@/app/api/admin/members/route")
    await GET(get("?q=a"))
    expect(m.volunteerFindMany.mock.calls[0][0].take).toBe(50)
  })

  it("keeps the whole list when nothing is searched", async () => {
    const { GET } = await import("@/app/api/admin/members/route")
    await GET(get(""))
    await GET(get("?tag=bar"))
    expect(m.volunteerFindMany.mock.calls.map((c) => c[0].take)).toEqual([undefined, undefined])
  })
})

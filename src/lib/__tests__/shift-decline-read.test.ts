// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, it, expect, vi } from "vitest"

const db = vi.hoisted(() => ({
  memberInvite: { findUnique: vi.fn() },
  registration: { findFirst: vi.fn() },
  shift: { findUnique: vi.fn() },
  shiftDecline: { findUnique: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: db }))
const resolveOrgSlug = vi.hoisted(() => vi.fn())
vi.mock("../resolve-org", () => ({ resolveOrgSlug }))

import { loadShiftDeclineTarget } from "../shift-decline-read"
import { linkToken, registrationToken } from "../token-vault"

/** One read for the « Je ne peux pas » page and its POST route (#1303). */

const NOW = new Date("2030-06-10T12:00:00Z")

const link = (over: Record<string, unknown> = {}) => ({
  volunteerId: "vol-1",
  eventId: "evt-1",
  volunteer: { active: true },
  event: {
    id: "evt-1",
    slug: "fete-du-village",
    title: "Fête du village",
    organizationId: "org-1",
    organization: { timeZone: "Europe/Zurich", active: true, suspendedAt: null },
  },
  ...over,
})

const shift = (over: Record<string, unknown> = {}) => ({
  id: "shift-1",
  eventId: "evt-1",
  roleName: "Bar",
  label: "Bar du soir",
  date: new Date("2030-06-15T00:00:00Z"),
  startTime: "18:00",
  endTime: "23:00",
  status: "open",
  capacity: 3,
  registrations: [],
  ...over,
})

const input = (over: Partial<Parameters<typeof loadShiftDeclineTarget>[0]> = {}) => ({
  secret: "invitation" as const,
  token: "tok-invite",
  shiftId: "shift-1",
  orgSlug: null,
  ...over,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  db.memberInvite.findUnique.mockResolvedValue(link())
  db.registration.findFirst.mockResolvedValue(link())
  db.shift.findUnique.mockResolvedValue(shift())
  db.shiftDecline.findUnique.mockResolvedValue(null)
})

afterEach(() => {
  vi.useRealTimers()
})

async function okTarget(over: Partial<Parameters<typeof loadShiftDeclineTarget>[0]> = {}) {
  const res = await loadShiftDeclineTarget(input(over))
  if (res.kind !== "ok") throw new Error(`expected ok, got ${res.kind}`)
  return res.target
}

describe("loadShiftDeclineTarget: resolving the secret", () => {
  it("looks an invitation up by the hash of its token", async () => {
    await loadShiftDeclineTarget(input())
    expect(db.memberInvite.findUnique.mock.calls[0][0].where).toEqual(linkToken.where("tok-invite"))
    expect(db.registration.findFirst).not.toHaveBeenCalled()
  })

  it("looks a personal link up among live registrations only", async () => {
    await loadShiftDeclineTarget(input({ secret: "registration", token: "tok-personal" }))
    const where = db.registration.findFirst.mock.calls[0][0].where
    expect(where).toMatchObject(registrationToken.where("tok-personal"))
    expect(where.status.in).toEqual(["active", "waiting", "offered", "requested"])
    expect(db.memberInvite.findUnique).not.toHaveBeenCalled()
  })

  it("answers invalid for an unknown invitation and an unknown or revoked personal link", async () => {
    db.memberInvite.findUnique.mockResolvedValue(null)
    expect(await loadShiftDeclineTarget(input())).toEqual({ kind: "invalid" })
    db.registration.findFirst.mockResolvedValue(null)
    expect(await loadShiftDeclineTarget(input({ secret: "registration" }))).toEqual({ kind: "invalid" })
    expect(db.shift.findUnique).not.toHaveBeenCalled()
  })

  it("answers invalid for a deactivated member, like an unknown link", async () => {
    db.memberInvite.findUnique.mockResolvedValue(link({ volunteer: { active: false } }))
    expect(await loadShiftDeclineTarget(input())).toEqual({ kind: "invalid" })
  })
})

describe("loadShiftDeclineTarget: host and organisation", () => {
  it("does not resolve any organisation on the main domain", async () => {
    await loadShiftDeclineTarget(input({ orgSlug: null }))
    expect(resolveOrgSlug).not.toHaveBeenCalled()
  })

  it("accepts a request on the host of the link's own organisation", async () => {
    resolveOrgSlug.mockResolvedValue({ org: { id: "org-1", slug: "village", name: "Village", publicTitle: null }, redirectUrl: null })
    const res = await loadShiftDeclineTarget(input({ orgSlug: "village" }))
    expect(res.kind).toBe("ok")
    expect(resolveOrgSlug).toHaveBeenCalledWith("village")
  })

  it("answers invalid on a foreign organisation's host", async () => {
    resolveOrgSlug.mockResolvedValue({ org: { id: "org-2", slug: "autre", name: "Autre", publicTitle: null }, redirectUrl: null })
    expect(await loadShiftDeclineTarget(input({ orgSlug: "autre" }))).toEqual({ kind: "invalid" })
    expect(db.shift.findUnique).not.toHaveBeenCalled()
  })

  it("answers invalid on an unknown organisation host", async () => {
    resolveOrgSlug.mockResolvedValue(null)
    expect(await loadShiftDeclineTarget(input({ orgSlug: "inconnu" }))).toEqual({ kind: "invalid" })
  })

  it("checks the host before the organisation's state, so a foreign host never learns it", async () => {
    resolveOrgSlug.mockResolvedValue(null)
    db.memberInvite.findUnique.mockResolvedValue(link({ event: { ...link().event, organization: { timeZone: null, active: false, suspendedAt: null } } }))
    expect(await loadShiftDeclineTarget(input({ orgSlug: "inconnu" }))).toEqual({ kind: "invalid" })
  })

  it("says the organisation is unavailable when it is deactivated or suspended, whatever the host", async () => {
    for (const organization of [
      { timeZone: null, active: false, suspendedAt: null },
      { timeZone: null, active: true, suspendedAt: new Date("2030-06-01T00:00:00Z") },
    ]) {
      db.memberInvite.findUnique.mockResolvedValue(link({ event: { ...link().event, organization } }))
      expect(await loadShiftDeclineTarget(input())).toEqual({ kind: "org_unavailable" })
    }
    expect(db.shift.findUnique).not.toHaveBeenCalled()
  })
})

describe("loadShiftDeclineTarget: the shift", () => {
  it("answers invalid for a shift of another event", async () => {
    db.shift.findUnique.mockResolvedValue(shift({ eventId: "evt-2" }))
    expect(await loadShiftDeclineTarget(input())).toEqual({ kind: "invalid" })
    expect(db.shiftDecline.findUnique).not.toHaveBeenCalled()
  })

  it("returns a deleted state, without reading any answer, when the shift is gone", async () => {
    db.shift.findUnique.mockResolvedValue(null)
    const target = await okTarget()
    expect(target.shift).toBeNull()
    expect(target.declinedAt).toBeNull()
    expect(target.state).toEqual({ kind: "deleted" })
    expect(db.shiftDecline.findUnique).not.toHaveBeenCalled()
  })

  it("carries the link's identifiers and the organisation's time zone", async () => {
    const target = await okTarget({ secret: "registration", token: "tok-personal" })
    expect(target).toMatchObject({
      secret: "registration",
      token: "tok-personal",
      shiftId: "shift-1",
      volunteerId: "vol-1",
      eventId: "evt-1",
      eventSlug: "fete-du-village",
      eventTitle: "Fête du village",
      organizationId: "org-1",
      timeZone: "Europe/Zurich",
    })
  })

  it("reads the answer of this member on this shift", async () => {
    await loadShiftDeclineTarget(input())
    expect(db.shiftDecline.findUnique).toHaveBeenCalledWith({
      where: { shiftId_volunteerId: { shiftId: "shift-1", volunteerId: "vol-1" } },
      select: { declinedAt: true },
    })
  })
})

describe("loadShiftDeclineTarget: the state", () => {
  it("is open for a future shift with a free place", async () => {
    const target = await okTarget()
    expect(target.state).toEqual({ kind: "open" })
    expect(target.declinedAt).toBeNull()
    expect(target.shift).toMatchObject({ id: "shift-1", roleName: "Bar", capacity: 3, active: 0 })
  })

  it("counts only confirmed places as active, not waiting ones", async () => {
    db.shift.findUnique.mockResolvedValue(
      shift({
        capacity: 2,
        registrations: [
          { volunteerId: "vol-2", status: "active" },
          { volunteerId: "vol-3", status: "waiting" },
        ],
      }),
    )
    const target = await okTarget()
    expect(target.shift?.active).toBe(1)
    expect(target.state).toEqual({ kind: "open" })
  })

  it("is full when the confirmed places reach the capacity", async () => {
    db.shift.findUnique.mockResolvedValue(
      shift({ capacity: 2, registrations: [{ volunteerId: "vol-2", status: "active" }, { volunteerId: "vol-3", status: "active" }] }),
    )
    expect((await okTarget()).state).toEqual({ kind: "full" })
  })

  it("is cancelled for a cancelled shift", async () => {
    db.shift.findUnique.mockResolvedValue(shift({ status: "cancelled" }))
    expect((await okTarget()).state).toEqual({ kind: "cancelled" })
  })

  it("is registered when the member holds a live place on that shift, whatever its status", async () => {
    db.shift.findUnique.mockResolvedValue(shift({ registrations: [{ volunteerId: "vol-1", status: "waiting" }] }))
    expect((await okTarget()).state).toEqual({ kind: "registered", status: "waiting" })
  })

  it("ignores the places of other members when deciding « registered »", async () => {
    db.shift.findUnique.mockResolvedValue(shift({ registrations: [{ volunteerId: "vol-2", status: "active" }] }))
    expect((await okTarget()).state).toEqual({ kind: "open" })
  })

  it("is declined with its date once the member answered no", async () => {
    const declinedAt = new Date("2030-06-05T09:30:00Z")
    db.shiftDecline.findUnique.mockResolvedValue({ declinedAt })
    const target = await okTarget()
    expect(target.declinedAt).toEqual(declinedAt)
    expect(target.state).toEqual({ kind: "declined", declinedAt })
  })

  it("is past once the shift started, judged at its real start in the organisation's zone", async () => {
    // 18:00 in Zurich on 2030-06-15 (UTC+2) is 16:00Z.
    vi.setSystemTime(new Date("2030-06-15T15:59:00Z"))
    expect((await okTarget()).state).toEqual({ kind: "open" })
    vi.setSystemTime(new Date("2030-06-15T16:00:00Z"))
    expect((await okTarget()).state).toEqual({ kind: "past" })
  })

  it("falls back to the default zone when the organisation has none", async () => {
    db.memberInvite.findUnique.mockResolvedValue(link({ event: { ...link().event, organization: { timeZone: null, active: true, suspendedAt: null } } }))
    const target = await okTarget()
    expect(typeof target.timeZone).toBe("string")
    expect(target.timeZone.length).toBeGreaterThan(0)
  })
})

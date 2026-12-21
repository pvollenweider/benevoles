// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))

import { DuplicateError, OverlapError, planSignupPlacements, type SignupTx } from "../signup-transaction"
import { ShiftFullError } from "../registration-capacity"
import { RoleLimitError } from "../role-limit"

// The sign-up checks under lock (#1777 step 4), shared by the public form and the sign-up to a
// series (#1921): with proof of the address a refusal is thrown, without it a conflict is returned
// (AUTHZ-01), and a full shift is refused for any address.

type Reg = { shift: { id: string; label: string; roleName: string; date: Date; startTime: string; endTime: string; status: string; overlapAllowed: boolean } }

function fakeTx(opts: { held?: { label: string } | null; live?: Reg[]; occupied?: number; maxPerVolunteer?: number | null; heldOfRole?: number }) {
  return {
    registration: {
      findFirst: vi.fn().mockResolvedValue(opts.held ? { shift: { label: opts.held.label } } : null),
      findMany: vi.fn().mockImplementation(async (args: { select?: unknown }) =>
        args.select ? Array.from({ length: opts.heldOfRole ?? 0 }, () => ({ shift: { roleName: "Caisse" } })) : opts.live ?? []),
      groupBy: vi.fn().mockImplementation(async (args: { _count?: unknown }) =>
        args._count ? [{ shiftId: "s1", _count: { _all: opts.occupied ?? 0 } }] : []),
    },
    shift: {
      findMany: vi.fn().mockImplementation(async (args: { where: { assignedOnly?: boolean } }) =>
        args.where.assignedOnly ? [] : opts.maxPerVolunteer ? [{ roleName: "Caisse", maxPerVolunteer: opts.maxPerVolunteer }] : []),
    },
  } as unknown as SignupTx
}

const shift = {
  id: "s1", status: "open", capacity: 2, waitlistEnabled: false, requiresApproval: false, date: new Date("2027-01-12T00:00:00Z"),
  startTime: "17:00", endTime: "20:00", label: "Caisse mardi", roleName: "Caisse", minAge: null, overlapAllowed: false, mealOnTheGo: false, placeId: null,
}
const base = { eventId: "e1", volunteerId: "v1", shiftIds: ["s1"], current: [shift], notPending: {}, hiddenRoles: new Set<string>(), overlapsAllowed: false, viaShiftShareLink: false }

describe("planSignupPlacements", () => {
  it("places a free shift as active", async () => {
    const out = await planSignupPlacements(fakeTx({}), { ...base, proven: true })
    expect(out.conflict).toBeNull()
    expect(out.placements.map((p) => p.placement.status)).toEqual(["active"])
  })

  it("throws a duplicate with proof, records a conflict without it", async () => {
    await expect(planSignupPlacements(fakeTx({ held: { label: "Caisse mardi" } }), { ...base, proven: true })).rejects.toBeInstanceOf(DuplicateError)
    const out = await planSignupPlacements(fakeTx({ held: { label: "Caisse mardi" } }), { ...base, proven: false })
    expect(out.conflict).toEqual({ kind: "duplicate", shift: "Caisse mardi" })
  })

  it("throws an overlap with proof", async () => {
    const live: Reg[] = [{ shift: { id: "o1", label: "Accueil mardi", roleName: "Accueil", date: shift.date, startTime: "18:00", endTime: "19:00", status: "open", overlapAllowed: false } }]
    await expect(planSignupPlacements(fakeTx({ live }), { ...base, proven: true })).rejects.toBeInstanceOf(OverlapError)
  })

  it("refuses a full shift for any address", async () => {
    await expect(planSignupPlacements(fakeTx({ occupied: 2 }), { ...base, proven: false })).rejects.toBeInstanceOf(ShiftFullError)
  })

  it("throws a limit per poste with proof once the person already holds the maximum", async () => {
    await expect(planSignupPlacements(fakeTx({ maxPerVolunteer: 1, heldOfRole: 1 }), { ...base, proven: true })).rejects.toBeInstanceOf(RoleLimitError)
    const out = await planSignupPlacements(fakeTx({ maxPerVolunteer: 1, heldOfRole: 1 }), { ...base, proven: false })
    expect(out.conflict).toEqual({ kind: "role_limit", roleName: "Caisse", max: 1 })
  })

  it("gives no waitlist entry through a shift share link", async () => {
    const waitlisted = { ...shift, waitlistEnabled: true }
    const out = await planSignupPlacements(fakeTx({ occupied: 1 }), { ...base, current: [{ ...waitlisted, capacity: 2 }], proven: true })
    expect(out.placements[0].placement.status).toBe("active")
    await expect(planSignupPlacements(fakeTx({ occupied: 2 }), { ...base, current: [waitlisted], proven: true, viaShiftShareLink: true })).rejects.toBeInstanceOf(ShiftFullError)
    const queued = await planSignupPlacements(fakeTx({ occupied: 2 }), { ...base, current: [waitlisted], proven: true })
    expect(queued.placements[0].placement.status).toBe("waiting")
  })
})

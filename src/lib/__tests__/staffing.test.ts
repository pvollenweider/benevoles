import { describe, it, expect } from "vitest"
import { fillPercent, SHIFT_PLACES_MAX, shiftCapacityProblem, staffingSummary, type StaffingShift } from "../staffing"
import { staffingHeadline } from "../staffing-text"
import { shiftProblemText } from "../shift-problem-text"
import type { ShiftProblem } from "../shift-problems"
import { textsOf } from "@/i18n/testing"

const tFields = textsOf("shiftFields")
const tStaffing = textsOf("staffing")
/** A refusal, in its words. */
const said = (problem: ShiftProblem | null) => problem && shiftProblemText(tFields, problem)

const shift = (over: Partial<StaffingShift> & { id: string }): StaffingShift => ({
  roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "10:00", endTime: "12:00",
  capacity: 3, active: 0, waiting: 0, closed: false, ...over,
})

const shifts = [
  shift({ id: "bar1", active: 3 }),                                        // full
  shift({ id: "bar2", startTime: "12:00", endTime: "14:00", active: 1 }), // 2 missing
  shift({ id: "bar3", startTime: "14:00", endTime: "16:00", active: 3, waiting: 2 }), // full, waitlist
  shift({ id: "acc1", roleName: "Accueil", capacity: 2, active: 0 }),     // empty role, 2 missing
  shift({ id: "acc2", roleName: "Accueil", date: "2026-07-05", capacity: 4, active: 0 }), // 4 missing
  shift({ id: "cai1", roleName: "Caisse", capacity: 2, active: 0, closed: true }), // closed: not counted
]

describe("staffingSummary", () => {
  const s = staffingSummary(shifts, ["Bar"])

  it("lists roles with nobody, with their shift count and capacity", () => {
    expect(s.emptyRoles).toEqual([
      { roleName: "Accueil", shiftCount: 2, capacity: 6 },
      { roleName: "Caisse", shiftCount: 1, capacity: 2 },
    ])
  })

  it("orders under-filled shifts by people missing, then date; closed shifts left out", () => {
    expect(s.underfilled.map((x) => [x.id, x.missing])).toEqual([["acc2", 4], ["acc1", 2], ["bar2", 2]])
  })

  it("groups full and waitlisted shifts, a shift in one group only", () => {
    expect(s.full.map((x) => x.id)).toEqual(["bar1"])
    expect(s.waitlisted.map((x) => [x.id, x.waiting])).toEqual([["bar3", 2]])
  })

  it("names roles without a sector leader", () => {
    expect(s.rolesWithoutLeader).toEqual(["Accueil", "Caisse"])
    expect(s.usesLeaders).toBe(true)
    expect(staffingSummary(shifts, []).usesLeaders).toBe(false)
  })

  it("totals people and spots, closed shifts not counted as missing", () => {
    expect(s.totals).toEqual({ shifts: 6, capacity: 17, active: 7, missing: 8, waiting: 2, requested: 0 })
  })

  it("handles an event without shifts", () => {
    const e = staffingSummary([], [])
    expect(e.emptyRoles).toEqual([])
    expect(e.totals.missing).toBe(0)
  })
})

describe("staffingHeadline", () => {
  it("says what's missing, or that everything is full", () => {
    expect(staffingHeadline(tStaffing, { shifts: 0, capacity: 0, active: 0, missing: 0, waiting: 0, requested: 0 })).toBe("Aucun créneau pour l'instant.")
    expect(staffingHeadline(tStaffing, { shifts: 2, capacity: 4, active: 4, missing: 0, waiting: 0, requested: 0 })).toBe("Tous les créneaux sont complets.")
    expect(staffingHeadline(tStaffing, { shifts: 7, capacity: 20, active: 8, missing: 12, waiting: 0, requested: 0 })).toBe("Il manque encore 12 personnes sur 20 places (7 créneaux).")
    expect(staffingHeadline(tStaffing, { shifts: 1, capacity: 1, active: 0, missing: 1, waiting: 0, requested: 0 })).toBe("Il manque encore 1 personne sur 1 place (1 créneau).")
  })

  it("fillPercent: clamped share, an empty capacity counts as full", () => {
    expect(fillPercent(0, 4)).toBe(0)
    expect(fillPercent(1, 3)).toBe(33)
    expect(fillPercent(5, 4)).toBe(100)
    expect(fillPercent(0, 0)).toBe(100)
  })
})

// Requests (#484) hold their spot: not missing, counted apart, never « empty ».
describe("staffing with pending requests", () => {
  const shift = { id: "n", roleName: "Navette", label: "Navette", date: "2030-06-01", startTime: "08:00", endTime: "12:00", capacity: 5, active: 0, waiting: 0, closed: false }
  it("a shift filled with requests misses nobody and its role isn't empty", () => {
    const s = staffingSummary([{ ...shift, requested: 5 }], [])
    expect(s.underfilled).toHaveLength(0)
    expect(s.emptyRoles).toHaveLength(0)
    expect(s.totals).toMatchObject({ missing: 0, requested: 5, active: 0 })
  })
  it("partly: the requests reduce what's missing", () => {
    expect(staffingSummary([{ ...shift, active: 1, requested: 2 }], []).underfilled[0].missing).toBe(2)
  })
})

describe("shiftCapacityProblem", () => {
  it("accepts a whole number from 1 to SHIFT_PLACES_MAX", () => {
    expect(said(shiftCapacityProblem(1))).toBeNull()
    expect(said(shiftCapacityProblem(SHIFT_PLACES_MAX))).toBeNull()
  })

  it("refuses more places than SHIFT_PLACES_MAX, none, or a fraction", () => {
    expect(said(shiftCapacityProblem(SHIFT_PLACES_MAX + 1))).toBe(`Un créneau ne peut pas dépasser ${SHIFT_PLACES_MAX} places.`)
    expect(said(shiftCapacityProblem(2 ** 31))).not.toBeNull()
    expect(said(shiftCapacityProblem(0))).toBe("Indiquez au moins une personne par créneau.")
    expect(said(shiftCapacityProblem(-1))).not.toBeNull()
    expect(said(shiftCapacityProblem(2.5))).toBe("Les places sont un nombre entier de personnes.")
  })
})

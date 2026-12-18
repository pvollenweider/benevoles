// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * A new event proposed by an MCP assistant (#1742, lot 5b): `create_event` first, then sectors and
 * shifts of that event, checked against its own days and the organisation's default for sectors.
 */

const m = vi.hoisted(() => ({ defaults: vi.fn() }))
vi.mock("@/lib/event-create", () => ({ newEventDefaults: m.defaults }))

import { checkProposal } from "@/lib/mcp-change-proposals"

const NOW = new Date("2027-06-01T10:00:00Z")
const db = { organization: { findUnique: async () => ({ timeZone: "Europe/Zurich" }) } }
const EVENT = { op: "create_event", title: "Fête du village", startDate: "2027-07-03", endDate: "2027-07-04" }
const SHIFT = { op: "create_shift", roleName: "Bar", label: "Soir", date: "2027-07-03", startTime: "18:00", endTime: "23:00", capacity: 4 }

beforeEach(() => {
  m.defaults.mockReset()
  m.defaults.mockResolvedValue({ org: null, sectorsEnabled: true })
})

describe("checkProposal, a new event", () => {
  it("accepts an event with its sectors and shifts, previews it, and records the sectors default it relies on", async () => {
    const r = await checkProposal(db, "org-a", null, [
      { ...EVENT, location: "Place du village", registrationOpensAt: "2027-06-15T18:00", registrationClosesAt: "2027-07-02T20:00", cancelDeadlineDays: 2 },
      { op: "create_sector", ref: "bar", name: "Bar" },
      { ...SHIFT, sectorRef: "bar" },
      { ...SHIFT, roleName: "Rangement", label: "Matin", date: "2027-07-04", startTime: "08:00", endTime: "12:00" },
    ], NOW)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.preview).toMatchObject({ eventCreated: { title: "Fête du village", startDate: "2027-07-03", endDate: "2027-07-04" }, sectorsCreated: 1, shiftsCreated: 2, shiftsEdited: 0 })
    expect(r.baseline.newEvent).toEqual({ sectorsEnabled: true })
  })

  it("requires create_event first and only once, and refuses edits or existing sectors in a new event", async () => {
    expect(await checkProposal(db, "org-a", null, [SHIFT, EVENT], NOW)).toEqual({ ok: false, problems: [{ index: 0, message: "La première opération crée l'événement : create_event." }] })
    const r = await checkProposal(db, "org-a", null, [
      EVENT,
      EVENT,
      { op: "update_shift", shiftId: "sh-1", set: { capacity: 5 } },
      { op: "rename_sector", sectorId: "sec-1", name: "Bar" },
      { ...SHIFT, sectorId: "sec-1" },
    ], NOW)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.problems.map((p) => p.index)).toEqual([1, 2, 3, 4])
  })

  it("refuses ended dates, an end before the start, a reserved title and a sign-up window in the wrong order", async () => {
    const one = async (event: Record<string, unknown>) => {
      const r = await checkProposal(db, "org-a", null, [{ ...EVENT, ...event }], NOW)
      return r.ok ? null : r.problems[0]
    }
    expect(await one({ startDate: "2027-05-01", endDate: "2027-05-02" })).toMatchObject({ index: 0, message: expect.stringContaining("passées") })
    expect(await one({ endDate: "2027-07-01" })).toMatchObject({ index: 0, message: "La date de fin ne peut pas précéder la date de début." })
    expect(await one({ title: "Admin" })).toMatchObject({ index: 0 })
    expect(await one({ registrationOpensAt: "2027-06-20T18:00", registrationClosesAt: "2027-06-10T18:00" })).toMatchObject({ index: 0, message: "La fermeture des inscriptions doit venir après leur ouverture." })
    // An event that ends today is still allowed.
    expect(await one({ startDate: "2027-05-30", endDate: "2027-06-01" })).toBeNull()
  })

  it("checks the shifts against the new event's days, with positions counted from create_event", async () => {
    const r = await checkProposal(db, "org-a", null, [EVENT, SHIFT, { ...SHIFT, date: "2027-07-05" }], NOW)
    expect(r).toEqual({ ok: false, problems: [{ index: 2, message: "Le créneau doit tomber pendant l'événement, entre sa date de début et sa date de fin." }] })
  })

  it("refuses sectors when the organisation does not turn them on for new events", async () => {
    m.defaults.mockResolvedValue({ org: null, sectorsEnabled: false })
    const r = await checkProposal(db, "org-a", null, [EVENT, { op: "create_sector", ref: "bar", name: "Bar" }], NOW)
    expect(r).toEqual({ ok: false, problems: [{ index: 1, message: expect.stringContaining("Les secteurs ne sont pas activés") }] })
  })

  it("refuses unknown event fields (publication, status) and create_event on an existing event", async () => {
    const r = await checkProposal(db, "org-a", null, [{ ...EVENT, publicStatus: "published" }], NOW)
    expect(r.ok).toBe(false)
    const existing = { event: { findFirst: async () => null } }
    expect(await checkProposal(existing, "org-a", "ev-1", [EVENT], NOW)).toEqual({ ok: false, problems: [{ index: 0, message: expect.stringContaining("propose_new_event") }] })
  })
})

import { describe, it, expect, afterAll, vi } from "vitest"

const guard = vi.hoisted(() => ({ value: null as unknown }))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: async () => guard.value }))
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))

/**
 * #866 on a real Postgres: a recurring permanence and its shifts are written through the
 * organisation's scoped client, the rule is invisible to another organisation, and deleting the
 * rule keeps its shifts (and their registrations).
 */

import { prisma } from "@/lib/prisma"
import { getOrgClient, TenantAccessError } from "@/lib/prisma-org"
import { generateRecurrence, planStop } from "@/lib/shift-recurrence"
import { loadRuleShifts } from "@/lib/shift-recurrence-data"
import { POST as stopRule } from "@/app/api/admin/shifts/recurrence/[id]/stop/route"

const url = process.env.DATABASE_URL
const tag = `int-recur-${Date.now()}`

describe.skipIf(!url)("recurring permanences on Postgres (#866)", () => {
  const ids: string[] = []

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: { in: ids } } })
    await prisma.$disconnect()
  })

  it("creates the rule and its shifts in the organisation, keeps the shifts when the rule goes", async () => {
    const orgA = await prisma.organization.create({ data: { name: `A ${tag}`, slug: `${tag}-a` } })
    const orgB = await prisma.organization.create({ data: { name: `B ${tag}`, slug: `${tag}-b` } })
    ids.push(orgA.id, orgB.id)
    const event = await prisma.event.create({ data: { organizationId: orgA.id, slug: "saison", title: "Saison", startDate: new Date("2026-09-01"), endDate: new Date("2027-06-30") } })

    const db = getOrgClient(orgA.id)
    const { shifts } = generateRecurrence({ from: "2026-09-01", until: "2026-12-31", weekdays: [3], everyWeeks: 1, startTime: "14:00", endTime: "17:00", slotMinutes: 180, holidays: "FR", closures: [] })
    const rule = await db.$transaction(async (tx) => {
      const rule = await tx.shiftRecurrence.create({
        data: { eventId: event.id, roleName: "Accueil", label: "Accueil", weekdays: [3], startTime: "14:00", endTime: "17:00", slotMinutes: 180, capacity: 2, fromDate: new Date("2026-09-01"), untilDate: new Date("2026-12-31"), holidays: "FR" },
      })
      await tx.shift.createMany({ data: shifts.map((s) => ({ eventId: event.id, roleName: "Accueil", label: "Accueil", capacity: 2, date: new Date(s.date), startTime: s.startTime, endTime: s.endTime, recurrenceId: rule.id })) })
      return rule
    })
    // Wednesdays from 2 September to 30 December 2026, 11 November being a Wednesday holiday.
    expect(await db.shift.count({ where: { recurrenceId: rule.id } })).toBe(18 - 1)

    // Another organisation sees nothing and can't touch it.
    const other = getOrgClient(orgB.id)
    expect(await other.shiftRecurrence.findUnique({ where: { id: rule.id } })).toBeNull()
    await expect(other.shiftRecurrence.delete({ where: { id: rule.id } })).rejects.toBeInstanceOf(TenantAccessError)

    await db.shiftRecurrence.delete({ where: { id: rule.id } })
    expect(await db.shift.count({ where: { eventId: event.id } })).toBe(17)
    expect(await db.shift.count({ where: { eventId: event.id, recurrenceId: null } })).toBe(17)
  })

  it("plans a stop from the real counts: empty dates removed, a date with someone listed", async () => {
    const org = await prisma.organization.create({ data: { name: `C ${tag}`, slug: `${tag}-c` } })
    ids.push(org.id)
    const event = await prisma.event.create({ data: { organizationId: org.id, slug: "saison", title: "Saison", startDate: new Date("2026-09-01"), endDate: new Date("2026-12-31") } })
    const db = getOrgClient(org.id)
    const rule = await db.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse", weekdays: [6], startTime: "09:00", endTime: "12:00", slotMinutes: 180, capacity: 2, fromDate: new Date("2026-09-05"), untilDate: new Date("2026-09-26") },
    })
    const dates = ["2026-09-05", "2026-09-12", "2026-09-19", "2026-09-26"]
    for (const d of dates) await db.shift.create({ data: { eventId: event.id, roleName: "Caisse", label: "Caisse", capacity: 2, date: new Date(d), startTime: "09:00", endTime: "12:00", recurrenceId: rule.id } })
    const target = await db.shift.findFirstOrThrow({ where: { recurrenceId: rule.id, date: new Date("2026-09-19") } })
    const volunteer = await prisma.volunteer.create({ data: { organizationId: org.id, firstName: "Ana", lastName: "Test", email: `${tag}@example.org` } })
    await prisma.registration.create({ data: { eventId: event.id, shiftId: target.id, volunteerId: volunteer.id, status: "active", editTokenHash: `${tag}-hash` } })

    const loaded = await loadRuleShifts(db, rule.id)
    expect(loaded?.shifts.map((s) => [s.date, s.committed])).toEqual(dates.map((d) => [d, d === "2026-09-19" ? 1 : 0]))
    const plan = planStop(loaded!.shifts, "2026-09-12")
    expect(plan.remove).toHaveLength(2)
    expect(plan.withPeople.map((s) => s.date)).toEqual(["2026-09-19"])
    expect(await loadRuleShifts(getOrgClient(ids[1]), rule.id)).toBeNull()
  })

  it("stops without deleting a date that has a pending draft, and ends a waitlist quietly (#1787)", async () => {
    const org = await prisma.organization.create({ data: { name: `D ${tag}`, slug: `${tag}-d` } })
    ids.push(org.id)
    const event = await prisma.event.create({ data: { organizationId: org.id, slug: "saison", title: "Saison", startDate: new Date("2026-09-01"), endDate: new Date("2026-12-31") } })
    const db = getOrgClient(org.id)
    guard.value = { db, organizationId: org.id, session: { user: { id: "admin-1", email: `${tag}-admin@example.org` } } }
    const rule = await db.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse", weekdays: [6], startTime: "09:00", endTime: "12:00", slotMinutes: 180, capacity: 1, fromDate: new Date("2026-09-05"), untilDate: new Date("2026-09-26") },
    })
    const shiftOn = async (d: string) => db.shift.create({ data: { eventId: event.id, roleName: "Caisse", label: "Caisse", capacity: 1, date: new Date(d), startTime: "09:00", endTime: "12:00", recurrenceId: rule.id } })
    const [empty, drafted, waited] = [await shiftOn("2026-09-12"), await shiftOn("2026-09-19"), await shiftOn("2026-09-26")]
    const volunteer = await prisma.volunteer.create({ data: { organizationId: org.id, firstName: "Nadia", lastName: "Rochat", email: `${tag}-d@example.org` } })
    await prisma.draftAssignment.create({ data: { eventId: event.id, shiftId: drafted.id, volunteerId: volunteer.id, shiftTerms: "t", availabilityStamp: "s", reviewedAt: new Date() } })
    const waiting = await prisma.registration.create({ data: { eventId: event.id, shiftId: waited.id, volunteerId: volunteer.id, status: "waiting", waitingPosition: 1, editTokenHash: `${tag}-wait` } })

    const res = await stopRule(new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: "2026-09-12" }) }), { params: Promise.resolve({ id: rule.id }) })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ removed: [empty.id], cancelled: [drafted.id, waited.id] })
    expect(await prisma.shift.findUnique({ where: { id: drafted.id }, select: { status: true } })).toEqual({ status: "cancelled" })
    expect(await prisma.draftAssignment.count({ where: { shiftId: drafted.id } })).toBe(1)
    expect(await prisma.registration.findUniqueOrThrow({ where: { id: waiting.id }, select: { status: true, waitingPosition: true } })).toEqual({ status: "cancelled", waitingPosition: null })
  })

  it("ends the series following a stopped permanence, and moves them with its new hours (#1921)", async () => {
    const org = await prisma.organization.create({ data: { name: `E ${tag}`, slug: `${tag}-e` } })
    ids.push(org.id)
    const event = await prisma.event.create({ data: { organizationId: org.id, slug: "saison", title: "Saison", startDate: new Date("2026-09-01"), endDate: new Date("2026-12-31") } })
    const db = getOrgClient(org.id)
    guard.value = { db, organizationId: org.id, session: { user: { id: "admin-1", email: `${tag}-admin@example.org` } } }
    const rule = await db.shiftRecurrence.create({
      data: { eventId: event.id, roleName: "Caisse", label: "Caisse", weekdays: [6], startTime: "09:00", endTime: "12:00", slotMinutes: 180, capacity: 2, fromDate: new Date("2026-09-05"), untilDate: new Date("2026-10-31") },
    })
    for (const d of ["2026-09-05", "2026-09-12", "2026-09-19", "2026-09-26"]) {
      await db.shift.create({ data: { eventId: event.id, roleName: "Caisse", label: "Caisse", capacity: 2, date: new Date(d), startTime: "09:00", endTime: "12:00", recurrenceId: rule.id } })
    }
    const person = (n: string) => prisma.volunteer.create({ data: { organizationId: org.id, firstName: n, lastName: "Rochat", email: `${tag}-${n}@example.org` } })
    const series = async (volunteerId: string, fromDay: string, untilDay?: string) => prisma.registrationSeries.create({
      data: { eventId: event.id, recurrenceId: rule.id, volunteerId, startTime: "09:00", fromDay: new Date(fromDay), untilDay: untilDay ? new Date(untilDay) : null },
    })
    const nadia = await person("Nadia")
    const early = await series(nadia.id, "2026-09-05")
    const late = await series((await person("Karim")).id, "2026-09-26")
    const post = (path: string, body: unknown) => new Request(`http://localhost/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })

    // New hours from the 12th: the live series follow the new start.
    const { POST: changeRule } = await import("@/app/api/admin/shifts/recurrence/[id]/change/route")
    const changed = await changeRule(post("change", { from: "2026-09-12", startTime: "10:00", endTime: "13:00" }), { params: Promise.resolve({ id: rule.id }) })
    expect(changed.status).toBe(200)
    const read = (id: string) => prisma.registrationSeries.findUniqueOrThrow({ where: { id }, select: { status: true, startTime: true, untilDay: true } })
    expect((await read(early.id)).startTime).toBe("10:00")
    // Back to 09:00 while Nadia also follows 09:00 from a date left at the old start: the change
    // goes through, her 10:00 series stays as it is rather than breaking the one-live-series rule.
    const again = await series(nadia.id, "2026-09-05")
    const back = await changeRule(post("change", { from: "2026-09-12", startTime: "09:00", endTime: "12:00" }), { params: Promise.resolve({ id: rule.id }) })
    expect(back.status).toBe(200)
    expect((await read(early.id)).startTime).toBe("10:00")
    expect((await read(again.id)).startTime).toBe("09:00")

    // Stopped from the 19th: the series begun before keeps its dates and ends the day before; the
    // one starting after never starts.
    const stopped = await stopRule(post("stop", { from: "2026-09-19" }), { params: Promise.resolve({ id: rule.id }) })
    expect(stopped.status).toBe(200)
    // An open end too: « until the permanence ends » is now the day before the stop.
    expect(await read(early.id)).toMatchObject({ status: "active", untilDay: new Date("2026-09-18") })
    expect(await read(again.id)).toMatchObject({ status: "active", untilDay: new Date("2026-09-18") })
    expect((await read(late.id)).status).toBe("stopped")

    // Stopped from its first day: the rule goes, every series with it.
    const ended = await stopRule(post("stop", { from: "2026-09-05" }), { params: Promise.resolve({ id: rule.id }) })
    expect(ended.status).toBe(200)
    expect(await ended.json()).toMatchObject({ ruleDeleted: true })
    expect((await read(early.id)).status).toBe("stopped")
  })
})

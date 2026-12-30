import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { registrationToken } from "@/lib/token-vault"
import { setOutsideVolunteering } from "@/lib/admin-registration-actions"
import { loadVolunteerHourData } from "@/lib/volunteer-certificate-data"
import { loadReturningVolunteerIds } from "@/lib/returning-volunteers"
import { loadDashboardStats } from "@/lib/dashboard-stats"
import { loadOrganisationReport } from "@/lib/organisation-report-data"
import { volunteerHourEntries } from "@/lib/volunteer-hours"

// Places held outside volunteering (#1929), on a real database: the marker is written once, logged
// once, and every figure read from the database leaves those places out while the shift stays full.
const RUN = !!process.env.DATABASE_URL
const tag = `outside-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
const TZ = "Europe/Zurich"
const actor = { type: "admin" as const, id: "admin-1" }

describe.skipIf(!RUN)("places outside volunteering", () => {
  let orgId = "", firstEvent = "", nextEvent = "", shiftId = "", employee = "", volunteer = "", regEmployee = ""

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: tag, slug: tag } })).id
    const event = (suffix: string, day: string) => prisma.event.create({ data: { organizationId: orgId, title: suffix, slug: `${tag}-${suffix}`, startDate: new Date(day), endDate: new Date(day) } })
    firstEvent = (await event("first", "2026-03-02T00:00:00Z")).id
    const second = await event("next", "2026-04-06T00:00:00Z")
    nextEvent = second.id
    shiftId = (await prisma.shift.create({ data: { eventId: firstEvent, roleName: "Caisse", label: "Caisse", date: new Date("2026-03-02T00:00:00Z"), startTime: "09:00", endTime: "12:00", capacity: 2 } })).id
    employee = (await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Paul", lastName: "Lefèvre" } })).id
    volunteer = (await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Léa", lastName: "Fontaine" } })).id
    const register = (volunteerId: string, n: number) => prisma.registration.create({ data: { eventId: firstEvent, shiftId, volunteerId, status: "active", checkedInAt: new Date("2026-03-02T08:00:00Z"), ...registrationToken.data(`${tag}-${n}`) } })
    regEmployee = (await register(employee, 1)).id
    await register(volunteer, 2)
  })

  afterAll(async () => {
    await prisma.eventLog.deleteMany({ where: { eventId: { in: [firstEvent, nextEvent] } } })
    await prisma.registration.deleteMany({ where: { eventId: firstEvent } })
    await prisma.event.deleteMany({ where: { organizationId: orgId } })
    await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
    await prisma.organization.delete({ where: { id: orgId } })
    await prisma.$disconnect()
  })

  it("marks once and logs once, even when two devices ask at the same time", async () => {
    const db = getOrgClient(orgId)
    const target = { id: regEmployee, eventId: firstEvent, shiftId, status: "active" }
    const results = await Promise.all([setOutsideVolunteering(db, actor, [target], true), setOutsideVolunteering(db, actor, [target], true)])
    expect(results.flat()).toEqual([regEmployee])
    expect(await prisma.eventLog.count({ where: { eventId: firstEvent, action: "registration.marked_outside_volunteering" } })).toBe(1)
  })

  it("leaves the place out of the certificate, the report, the returning split and the volunteers count", async () => {
    const db = getOrgClient(orgId)
    const hours = async (id: string) => volunteerHourEntries((await loadVolunteerHourData(db, id))!.registrations, TZ).length
    expect(await hours(employee)).toBe(0)
    expect(await hours(volunteer)).toBe(1)

    const report = JSON.stringify(await loadOrganisationReport(db, { from: "2026-01-01", to: "2026-12-31" }, TZ))
    const alone = JSON.stringify(await (async () => {
      await prisma.registration.update({ where: { id: regEmployee }, data: { status: "cancelled" } })
      try { return await loadOrganisationReport(db, { from: "2026-01-01", to: "2026-12-31" }, TZ) } finally { await prisma.registration.update({ where: { id: regEmployee }, data: { status: "active" } }) }
    })())
    expect(report).toBe(alone)

    const returning = await loadReturningVolunteerIds(db, { id: nextEvent, kind: "benevolat", startDate: new Date("2026-04-06T00:00:00Z") }, [employee, volunteer])
    expect([...returning]).toEqual([volunteer])

    const stats = await loadDashboardStats(db, new Date("2026-03-01T00:00:00Z"))
    expect(stats.totalVolunteers).toBe(1)
    // The place is really held: two people on two places.
    expect(stats.totalRegistered).toBe(2)
    expect(stats.fillRate).toBe(100)
  })

  it("gives no volunteer hours, report line, nor returning volunteer from an activity (#2049)", async () => {
    const db = getOrgClient(orgId)
    const report = async () => loadOrganisationReport(db, { from: "2026-01-01", to: "2026-12-31" }, TZ)
    const next = { id: nextEvent, startDate: new Date("2026-04-06T00:00:00Z") }
    await prisma.event.update({ where: { id: firstEvent }, data: { kind: "activite" } })
    try {
      expect(volunteerHourEntries((await loadVolunteerHourData(db, volunteer))!.registrations, TZ)).toEqual([])
      expect((await report()).total).toMatchObject({ events: 0, plannedMinutes: 0 })
      expect((await loadDashboardStats(db, new Date("2026-03-01T00:00:00Z"))).totalVolunteers).toBe(0)
      expect(await loadReturningVolunteerIds(db, { ...next, kind: "benevolat" }, [volunteer])).toEqual(new Set())
      // Someone who came to an activity is returning to the next one.
      expect(await loadReturningVolunteerIds(db, { ...next, kind: "activite" }, [volunteer])).toEqual(new Set([volunteer]))
    } finally { await prisma.event.update({ where: { id: firstEvent }, data: { kind: "benevolat" } }) }
    expect((await report()).total.events).toBe(1)
  })

  it("counts again once the marker is removed", async () => {
    const db = getOrgClient(orgId)
    expect(await setOutsideVolunteering(db, actor, [{ id: regEmployee, eventId: firstEvent, shiftId, status: "active" }], false)).toEqual([regEmployee])
    expect(volunteerHourEntries((await loadVolunteerHourData(db, employee))!.registrations, TZ)).toHaveLength(1)
  })
})

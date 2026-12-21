// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The organisers' calendar subscription (#1938) against a real database: the account's own
 * address gives every event of its organisation (not another's), with the fill and no volunteer
 * name; a new address, « Arrêter », an inactive account or a front-desk role stop the old one.
 */
import { describe, it, expect, afterAll, beforeAll } from "vitest"
import { prisma } from "@/lib/prisma"
import { registrationToken } from "@/lib/token-vault"
import { generateToken } from "@/lib/utils"
import { setTeamCalendar } from "@/lib/team-calendar-server"
import { GET as feed } from "@/app/api/public/mes-inscriptions/equipe/[token]/calendar.ics/route"

const url = process.env.DATABASE_URL
const tag = `int-teamcal-${Date.now()}`
let ip = 0

async function fetchFeed(address: string) {
  const token = new URL(address).pathname.split("/")[5]
  return feed(new Request(address, { headers: { "x-forwarded-for": `${tag}-${ip++}` } }), { params: Promise.resolve({ token }) })
}

describe.skipIf(!url)("organisers' calendar feed", () => {
  let orgId = ""
  let adminId = ""
  const future = new Date(Date.now() + 10 * 86_400_000)
  const day = new Date(`${future.toISOString().slice(0, 10)}T00:00:00Z`)

  beforeAll(async () => {
    process.env.AUTH_SECRET ??= "x".repeat(40)
    const org = await prisma.organization.create({ data: { name: "Fêtes de Montvert", slug: `${tag}-a` } })
    const other = await prisma.organization.create({ data: { name: "Autre", slug: `${tag}-b` } })
    orgId = org.id
    adminId = (await prisma.adminUser.create({ data: { name: "Élodie Rochat", email: `${tag}-a@example.org`, role: "organizer", organizationId: org.id, passwordHash: "x" } })).id
    const event = await prisma.event.create({ data: { organizationId: org.id, slug: "fete", title: "Fête du village", publicStatus: "published", startDate: day, endDate: day } })
    await prisma.event.create({ data: { organizationId: other.id, slug: "secret", title: "Événement d'une autre organisation", publicStatus: "published", startDate: day, endDate: day } })
      .then((e) => prisma.shift.create({ data: { eventId: e.id, roleName: "Bar", label: "Bar", date: day, startTime: "10:00", endTime: "12:00", capacity: 3 } }))
    const shift = await prisma.shift.create({ data: { eventId: event.id, roleName: "Buvette", label: "Buvette", date: day, startTime: "18:00", endTime: "20:00", capacity: 5 } })
    const v = await prisma.volunteer.create({ data: { organizationId: org.id, firstName: "Manon", lastName: "Aebi", email: `${tag}-manon@example.org` } })
    await prisma.registration.create({ data: { eventId: event.id, shiftId: shift.id, volunteerId: v.id, status: "active", source: "public_form", ...registrationToken.data(generateToken()) } })
  })

  afterAll(async () => {
    const orgs = await prisma.organization.findMany({ where: { slug: { startsWith: tag } }, select: { id: true } })
    const ids = orgs.map((o) => o.id)
    await prisma.registration.deleteMany({ where: { event: { organizationId: { in: ids } } } })
    await prisma.shift.deleteMany({ where: { event: { organizationId: { in: ids } } } })
    await prisma.event.deleteMany({ where: { organizationId: { in: ids } } })
    await prisma.volunteer.deleteMany({ where: { organizationId: { in: ids } } })
    await prisma.adminUser.deleteMany({ where: { email: { startsWith: tag } } })
    await prisma.organization.deleteMany({ where: { id: { in: ids } } })
    await prisma.$disconnect()
  })

  it("gives the organisation's events with their fill, nothing of another organisation and no volunteer name", async () => {
    const address = await setTeamCalendar(adminId, orgId, "create")
    if (!address || address === "not_found") throw new Error("no address")
    const res = await fetchFeed(address.https)
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toContain("text/calendar")
    const body = await res.text()
    expect(body).toContain("SUMMARY:Fête du village · 1/5 places")
    expect(body).not.toContain("autre organisation")
    expect(body).not.toContain("Manon")
    expect(body).not.toContain("Aebi")
  })

  it("stops the old address with a new one, with « Arrêter », and for an inactive account", async () => {
    const first = await setTeamCalendar(adminId, orgId, "create")
    const second = await setTeamCalendar(adminId, orgId, "create")
    if (!first || first === "not_found" || !second || second === "not_found") throw new Error("no address")
    expect((await fetchFeed(first.https)).status).toBe(410)
    expect((await fetchFeed(second.https)).status).toBe(200)

    await prisma.adminUser.update({ where: { id: adminId }, data: { isActive: false } })
    expect((await fetchFeed(second.https)).status).toBe(410)
    await prisma.adminUser.update({ where: { id: adminId }, data: { isActive: true } })

    await prisma.adminUser.update({ where: { id: adminId }, data: { role: "front_desk" } })
    expect((await fetchFeed(second.https)).status).toBe(410)
    await prisma.adminUser.update({ where: { id: adminId }, data: { role: "organizer" } })

    expect(await setTeamCalendar(adminId, orgId, "stop")).toBeNull()
    expect((await fetchFeed(second.https)).status).toBe(410)
  })

  it("never writes another organisation's account", async () => {
    expect(await setTeamCalendar(adminId, "another-org", "create")).toBe("not_found")
  })
})

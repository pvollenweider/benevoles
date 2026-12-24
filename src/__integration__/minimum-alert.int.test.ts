import { describe, it, expect, vi, afterAll, beforeAll } from "vitest"

/**
 * Alert under the minimum (#1924) against a real Postgres: who is written to, once per shift, two
 * passes at the same time, and a shift that recovers then drops again.
 */

vi.mock("next/server", () => ({ after: vi.fn() }))

import { prisma } from "@/lib/prisma"
import { openPayload } from "@/lib/notifications/outbox"
import { registrationToken } from "@/lib/token-vault"
import { sendMinimumAlerts } from "@/lib/minimum-alert-job"

const url = process.env.DATABASE_URL
const tag = `int-minalert-${Date.now()}`
const NOW = new Date("2026-10-14T08:00:00Z") // Wednesday, 10:00 in Zurich
const later = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000)
const day = (ymd: string) => new Date(`${ymd}T00:00:00Z`)

describe.skipIf(!url)("minimum alert on Postgres (#1924)", () => {
  let orgId = ""
  let n = 0
  const mails = async () => (await prisma.notificationOutbox.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "asc" } })).map((r) => ({ to: openPayload(r.payload).recipient.email, items: (openPayload(r.payload).data as { items: { label: string }[] }).items }))
  const event = (over: Record<string, unknown> = {}) =>
    prisma.event.create({ data: { organizationId: orgId, slug: `e${++n}`, title: "Accueil de nuit", startDate: day("2026-10-01"), endDate: day("2026-12-31"), publicStatus: "published", minimumAlertDays: 2, ...over } })
  const shift = (eventId: string, label: string, over: Record<string, unknown> = {}) =>
    prisma.shift.create({ data: { eventId, roleName: "Veille", label, date: day("2026-10-16"), startTime: "20:00", endTime: "08:00", capacity: 4, minVolunteers: 2, ...over } })
  const signUp = async (eventId: string, shiftId: string, status = "active") => {
    const v = await prisma.volunteer.create({ data: { organizationId: orgId, firstName: "Léa", lastName: `Fontaine ${++n}`, email: `${tag}-${n}@example.org` } })
    return prisma.registration.create({ data: { eventId, shiftId, volunteerId: v.id, status, source: "public_form", ...registrationToken.data(`${tag}-${n}`) } })
  }

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: tag, slug: tag, timeZone: "Europe/Zurich" } })).id
    const admin = (who: string, over: Record<string, unknown> = {}) => prisma.adminUser.create({ data: { organizationId: orgId, email: `${tag}-${who}@example.org`, name: who, passwordHash: "x", role: "admin", isActive: true, ...over } })
    await admin("samira")
    await admin("parti", { isActive: false })
    await admin("accueil", { role: "front_desk" })
  })
  afterAll(async () => {
    if (orgId) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: orgId } })
      await prisma.registration.deleteMany({ where: { event: { organizationId: orgId } } })
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.adminUser.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.delete({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  it("writes one summary per event to the active administrators, once, two passes at a time included", async () => {
    const on = await event()
    const short = await shift(on.id, "vendredi")
    await signUp(on.id, short.id)
    await signUp(on.id, short.id, "requested")
    await shift(on.id, "jeudi", { date: day("2026-10-15") })
    await shift(on.id, "trop loin", { date: day("2026-10-17") })
    await shift(on.id, "sans minimum", { minVolunteers: null })
    await shift(on.id, "annulé", { status: "cancelled" })
    await shift(on.id, "fermé", { status: "closed" })
    for (const over of [{ minimumAlertDays: null }, { publicStatus: "draft" }, { publicStatus: "archived" }]) await shift((await event(over)).id, "non concerné")

    await Promise.all([sendMinimumAlerts(NOW), sendMinimumAlerts(NOW)])
    await sendMinimumAlerts(later(1))
    const sent = await mails()
    expect(sent.map((m) => m.to)).toEqual([`${tag}-samira@example.org`])
    expect(sent[0].items).toMatchObject([
      { label: "jeudi", active: 0, requested: 0, minimum: 2 },
      { label: "vendredi", active: 1, requested: 1, minimum: 2, day: "vendredi 16 octobre" },
    ])

    // Back at its minimum, then short again: a second alert, about that shift only.
    const saved = await signUp(on.id, short.id)
    await sendMinimumAlerts(later(2))
    expect(await prisma.shiftMinimumAlert.count({ where: { shiftId: short.id } })).toBe(0)
    await prisma.registration.update({ where: { id: saved.id }, data: { status: "cancelled" } })
    await sendMinimumAlerts(later(3))
    const again = await mails()
    expect(again).toHaveLength(2)
    expect(again[1].items.map((i) => i.label)).toEqual(["vendredi"])
  })

  it("refuses a delay outside 1 to 3 days in the database", async () => {
    await expect(event({ minimumAlertDays: 4 })).rejects.toThrow()
    await expect(event({ minimumAlertDays: 0 })).rejects.toThrow()
  })
})

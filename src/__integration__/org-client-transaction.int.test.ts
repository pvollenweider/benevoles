// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, afterAll, beforeAll } from "vitest"

/**
 * The organisation's client inside an interactive transaction, on a real Postgres (#1848): its
 * ownership checks run in the transaction, so a row written earlier in the same transaction can
 * be built on, while another organisation's rows stay out of reach and a refusal rolls back.
 */

import { prisma } from "@/lib/prisma"
import { getOrgClient, TenantAccessError } from "@/lib/prisma-org"

const url = process.env.DATABASE_URL
const tag = `int-orgtx-${Date.now()}`
const day = new Date("2031-05-10")
const shiftData = (eventId: string, label: string) => ({ eventId, roleName: "Accueil", label, date: day, startTime: "08:00", endTime: "10:00", capacity: 3 })

describe.skipIf(!url)("org-scoped client in a transaction (#1848)", () => {
  let orgA = ""
  let orgB = ""
  let foreignEventId = ""
  let foreignShiftId = ""

  beforeAll(async () => {
    orgA = (await prisma.organization.create({ data: { name: `${tag}-a`, slug: `${tag}-a` } })).id
    orgB = (await prisma.organization.create({ data: { name: `${tag}-b`, slug: `${tag}-b` } })).id
    foreignEventId = (await prisma.event.create({ data: { organizationId: orgB, slug: `${tag}-b-e`, title: "Autre", startDate: day, endDate: day } })).id
    foreignShiftId = (await prisma.shift.create({ data: shiftData(foreignEventId, "B") })).id
  })

  afterAll(async () => {
    await prisma.event.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } })
    await prisma.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } })
    await prisma.$disconnect()
  })

  it("builds shifts on an event created in the same transaction, and edits them by id", async () => {
    const db = getOrgClient(orgA)
    const { eventId, label } = await db.$transaction(async (tx) => {
      const event = await tx.event.create({ data: { organizationId: orgA, slug: `${tag}-a-1`, title: "Fête", startDate: day, endDate: day } })
      const shift = await tx.shift.create({ data: shiftData(event.id, "Bar") })
      await tx.shift.createMany({ data: [shiftData(event.id, "Caisse"), shiftData(event.id, "Montage")] })
      const renamed = await tx.shift.update({ where: { id: shift.id }, data: { label: "Bar du soir" } })
      // A unique read sees the uncommitted row too.
      expect(await tx.shift.findUnique({ where: { id: shift.id } })).not.toBeNull()
      return { eventId: event.id, label: renamed.label }
    })
    expect(label).toBe("Bar du soir")
    expect(await prisma.shift.count({ where: { eventId } })).toBe(3)
  })

  it("still refuses another organisation's event and rolls the whole transaction back", async () => {
    const db = getOrgClient(orgA)
    const slug = `${tag}-a-2`
    await expect(db.$transaction(async (tx) => {
      await tx.event.create({ data: { organizationId: orgA, slug, title: "Fête 2", startDate: day, endDate: day } })
      await tx.shift.create({ data: shiftData(foreignEventId, "Intrus") })
    })).rejects.toBeInstanceOf(TenantAccessError)
    expect(await prisma.event.count({ where: { slug } })).toBe(0)
    expect(await prisma.shift.count({ where: { eventId: foreignEventId } })).toBe(1)
  })

  it("treats another organisation's row as missing in a transaction: read, update, upsert", async () => {
    const db = getOrgClient(orgA)
    await db.$transaction(async (tx) => {
      expect(await tx.shift.findUnique({ where: { id: foreignShiftId } })).toBeNull()
      await expect(tx.shift.update({ where: { id: foreignShiftId }, data: { label: "Pris" } })).rejects.toBeInstanceOf(TenantAccessError)
      await expect(tx.shift.upsert({ where: { id: foreignShiftId }, create: shiftData(foreignEventId, "X"), update: { label: "Pris" } })).rejects.toBeInstanceOf(TenantAccessError)
      // Multi-row operations keep the organisation's filter.
      expect(await tx.shift.count({ where: { id: foreignShiftId } })).toBe(0)
    })
    expect((await prisma.shift.findUniqueOrThrow({ where: { id: foreignShiftId } })).label).toBe("B")
  })

  it("an upsert creates under an event of the transaction, then updates its own row", async () => {
    const db = getOrgClient(orgA)
    const shiftId = await db.$transaction(async (tx) => {
      const event = await tx.event.create({ data: { organizationId: orgA, slug: `${tag}-a-3`, title: "Fête 3", startDate: day, endDate: day } })
      const created = await tx.shift.upsert({ where: { id: "00000000-0000-0000-0000-000000000000" }, create: shiftData(event.id, "Neuf"), update: {} })
      await tx.shift.upsert({ where: { id: created.id }, create: shiftData(event.id, "Jamais"), update: { label: "Mis à jour" } })
      return created.id
    })
    expect((await prisma.shift.findUniqueOrThrow({ where: { id: shiftId } })).label).toBe("Mis à jour")
  })

  it("forces the organisation on a direct model created in a transaction", async () => {
    const db = getOrgClient(orgA)
    const event = await db.$transaction((tx) => tx.event.create({ data: { organizationId: orgB, slug: `${tag}-a-4`, title: "Forcé", startDate: day, endDate: day } }))
    expect(event.organizationId).toBe(orgA)
  })
})

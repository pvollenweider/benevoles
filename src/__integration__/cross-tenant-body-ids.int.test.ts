// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest"

/**
 * Ids sent in the body of an admin route, against a real Postgres and the real org-scoped client
 * (src/lib/prisma-org.ts): an id of another organisation, or of another event of the same
 * organisation, never reaches a write or a rendered text. The route-level cross-tenant suite mocks
 * the client and proves the 404 reaction; this proves the filtering, for the routes whose body
 * ids no other integration test covers (drafts and a role's sector have their own).
 */

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }))
vi.mock("@/lib/notifications/channels/email", () => ({ emailChannel: { send: vi.fn() } }))
const guard = vi.hoisted(() => ({ value: null as unknown }))
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: async () => guard.value }))

import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { POST as invite } from "@/app/api/admin/events/[id]/invitations/route"
import { POST as openShifts } from "@/app/api/admin/events/[id]/open-shifts/route"
import { POST as preview } from "@/app/api/admin/events/[id]/preview/route"
import { POST as createShift } from "@/app/api/admin/shifts/route"
import { POST as createQuestion } from "@/app/api/admin/events/[id]/questions/route"

const url = process.env.DATABASE_URL
const tag = `int-xtenant-${Date.now()}`
const DAY = { date: new Date("2099-07-04T00:00:00Z"), startTime: "10:00", endTime: "12:00" }

describe.skipIf(!url)("body ids across organisations and events (cross-tenant, real client)", () => {
  let orgA = "", orgB = ""
  let eventId = "", siblingId = "", foreignEventId = ""
  const ids = { shift: "", siblingShift: "", foreignShift: "", member: "", foreigner: "", place: "", siblingPlace: "", foreignPlace: "", siblingSector: "", foreignSector: "", siblingQuestion: "", foreignQuestion: "" }

  beforeAll(async () => {
    orgA = (await prisma.organization.create({ data: { name: `Asso ${tag}`, slug: tag, timeZone: "Europe/Zurich", outboundEmailApprovedAt: new Date() } })).id
    orgB = (await prisma.organization.create({ data: { name: `Autre ${tag}`, slug: `${tag}-b`, timeZone: "Europe/Zurich", outboundEmailApprovedAt: new Date() } })).id
    guard.value = { db: getOrgClient(orgA), organizationId: orgA, session: { user: { id: "admin-a", email: `${tag}-admin@example.org` } } }
    const event = (organizationId: string, slug: string) => prisma.event.create({ data: { organizationId, slug, title: "Fête du village", publicStatus: "published", startDate: new Date("2099-07-04"), endDate: new Date("2099-07-05") } })
    eventId = (await event(orgA, `${tag}-e`)).id
    siblingId = (await event(orgA, `${tag}-s`)).id
    foreignEventId = (await event(orgB, `${tag}-f`)).id
    const shift = (evId: string, label: string) => prisma.shift.create({ data: { eventId: evId, roleName: label, label, capacity: 3, ...DAY } })
    ids.shift = (await shift(eventId, "Bar du soir")).id
    ids.siblingShift = (await shift(siblingId, "Buvette voisine")).id
    ids.foreignShift = (await shift(foreignEventId, "Caisse ailleurs")).id
    ids.member = (await prisma.volunteer.create({ data: { organizationId: orgA, firstName: "Léa", lastName: "Rochat", email: `${tag}-lea@example.org` } })).id
    ids.foreigner = (await prisma.volunteer.create({ data: { organizationId: orgB, firstName: "Marc", lastName: "Favre", email: `${tag}-marc@example.org` } })).id
    ids.place = (await prisma.eventPlace.create({ data: { eventId, name: "Salle communale" } })).id
    ids.siblingPlace = (await prisma.eventPlace.create({ data: { eventId: siblingId, name: "Préau" } })).id
    ids.foreignPlace = (await prisma.eventPlace.create({ data: { eventId: foreignEventId, name: "Gymnase" } })).id
    ids.siblingSector = (await prisma.sector.create({ data: { eventId: siblingId, name: "Accueil" } })).id
    ids.foreignSector = (await prisma.sector.create({ data: { eventId: foreignEventId, name: "Logistique" } })).id
    ids.siblingQuestion = (await prisma.eventQuestion.create({ data: { eventId: siblingId, label: "Voiture ?", type: "yesno", position: 0 } })).id
    ids.foreignQuestion = (await prisma.eventQuestion.create({ data: { eventId: foreignEventId, label: "Permis ?", type: "yesno", position: 0 } })).id
  })

  afterAll(async () => {
    for (const id of [orgA, orgB].filter(Boolean)) {
      await prisma.notificationOutbox.deleteMany({ where: { organizationId: id } })
      await prisma.event.deleteMany({ where: { organizationId: id } })
      await prisma.volunteer.deleteMany({ where: { organizationId: id } })
      await prisma.organization.delete({ where: { id } })
    }
    await prisma.$disconnect()
  })

  const post = (path: string, body: unknown) => new Request(`http://localhost${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const params = (id: string) => ({ params: Promise.resolve({ id }) })

  it("invitations: only the organisation's own members are invited", async () => {
    expect((await invite(post(`/api/admin/events/${eventId}/invitations`, { volunteerIds: [ids.foreigner] }), params(eventId))).status).toBe(400)
    expect(await prisma.memberInvite.count({ where: { eventId } })).toBe(0)

    expect((await invite(post(`/api/admin/events/${eventId}/invitations`, { volunteerIds: [ids.member, ids.foreigner] }), params(eventId))).status).toBe(201)
    const invited = await prisma.memberInvite.findMany({ where: { eventId }, select: { volunteerId: true } })
    expect(invited.map((i) => i.volunteerId)).toEqual([ids.member])
    expect(await prisma.memberInvite.count({ where: { volunteerId: ids.foreigner } })).toBe(0)
    expect(await prisma.notificationOutbox.count({ where: { organizationId: orgB } })).toBe(0)
  })

  it("open shifts: another event's or organisation's shifts and people are left out", async () => {
    const body = (shiftIds: string[], volunteerIds: string[]) => ({ shiftIds, volunteerIds, includeDeclined: true, dryRun: true })
    const res = await openShifts(post(`/api/admin/events/${eventId}/open-shifts`, body([ids.shift, ids.siblingShift, ids.foreignShift], [ids.member, ids.foreigner])), params(eventId))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json).toMatchObject({ recipients: 1, skipped: 1, noLongerOpen: 2, previewName: "Léa" })
    expect(json.preview.html).toContain("Bar du soir")
    expect(json.preview.html).not.toContain("Buvette voisine")
    expect(json.preview.html).not.toContain("Caisse ailleurs")

    expect((await openShifts(post(`/api/admin/events/${eventId}/open-shifts`, body([ids.siblingShift, ids.foreignShift], [ids.member])), params(eventId))).status).toBe(409)
    expect((await openShifts(post(`/api/admin/events/${eventId}/open-shifts`, body([ids.shift], [ids.foreigner])), params(eventId))).status).toBe(400)
  })

  it("email preview: only this event's shifts are rendered", async () => {
    const only = await preview(post(`/api/admin/events/${eventId}/preview`, { firstName: "Léa", shiftIds: [ids.siblingShift, ids.foreignShift] }), params(eventId))
    expect(only.status).toBe(400)
    const mixed = await preview(post(`/api/admin/events/${eventId}/preview`, { firstName: "Léa", shiftIds: [ids.shift, ids.siblingShift, ids.foreignShift] }), params(eventId))
    expect(mixed.status).toBe(200)
    const text = JSON.stringify(await mixed.json())
    expect(text).toContain("Bar du soir")
    expect(text).not.toContain("Buvette voisine")
    expect(text).not.toContain("Caisse ailleurs")
  })

  it("new shift: a place or a sector of another event or organisation is refused, nothing written", async () => {
    const shift = (extra: Record<string, unknown>) => ({ eventId, roleName: "Parking", label: "Parking", date: "2099-07-04", startTime: "08:00", endTime: "10:00", capacity: 2, ...extra })
    for (const placeId of [ids.siblingPlace, ids.foreignPlace]) {
      const res = await createShift(post("/api/admin/shifts", shift({ placeId })))
      expect(res.status).toBe(400)
      expect((await res.json()).field).toBe("placeId")
    }
    for (const sectorId of [ids.siblingSector, ids.foreignSector]) {
      expect((await createShift(post("/api/admin/shifts", shift({ sectorId })))).status).toBeGreaterThanOrEqual(400)
    }
    expect(await prisma.shift.count({ where: { eventId, roleName: "Parking" } })).toBe(0)
    expect(await prisma.shift.count({ where: { OR: [{ placeId: { in: [ids.siblingPlace, ids.foreignPlace] } }, { sectorId: { in: [ids.siblingSector, ids.foreignSector] } }], eventId } })).toBe(0)

    // The same body with this event's own place is accepted: the refusals above are about the id.
    expect((await createShift(post("/api/admin/shifts", shift({ placeId: ids.place })))).status).toBe(201)
  })

  it("follow-up question: a parent of another event or organisation is refused, nothing written", async () => {
    for (const parentId of [ids.siblingQuestion, ids.foreignQuestion]) {
      const res = await createQuestion(post(`/api/admin/events/${eventId}/questions`, { label: "Combien de places ?", type: "text", parentId, showIfValues: ["oui"] }), params(eventId))
      expect(res.status).toBe(400)
      expect((await res.json()).field).toBe("parentId")
    }
    expect(await prisma.eventQuestion.count({ where: { eventId } })).toBe(0)
    expect(await prisma.eventQuestion.count({ where: { parentId: { in: [ids.siblingQuestion, ids.foreignQuestion] } } })).toBe(0)
  })

  it("a route given another organisation's event answers 404 through the real client", async () => {
    expect((await preview(post(`/api/admin/events/${foreignEventId}/preview`, { firstName: "Léa", shiftIds: [ids.foreignShift] }), params(foreignEventId))).status).toBe(404)
    expect((await invite(post(`/api/admin/events/${foreignEventId}/invitations`, { volunteerIds: [ids.member] }), params(foreignEventId))).status).toBe(404)
    expect((await createShift(post("/api/admin/shifts", { eventId: foreignEventId, roleName: "Bar", label: "Bar", date: "2099-07-04", startTime: "08:00", endTime: "10:00", capacity: 2 }))).status).toBe(404)
    expect(await prisma.memberInvite.count({ where: { eventId: foreignEventId } })).toBe(0)
    expect(await prisma.shift.count({ where: { eventId: foreignEventId } })).toBe(1)
  })
})

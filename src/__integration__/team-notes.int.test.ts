import { afterAll, beforeAll, describe, expect, it } from "vitest"

/**
 * Notes between teams (#1928) against a real Postgres, through the personal link's routes: who
 * reads, who writes, one's own deletion, a renamed poste, the event's setting, the 90 days.
 */

import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { registrationToken } from "@/lib/token-vault"
import { addPosteNote, deleteAnyNote, deletePosteNotes, loadAdminTeamNotes, noteablePostes, readPosteNote, renamePosteNotes } from "@/lib/team-notes-server"
import { runMemberErasure } from "@/lib/member-erasure-transaction"
import { runMemberMerge } from "@/lib/member-merge-transaction"
import { DELETE, GET, POST } from "@/app/api/public/registrations/[token]/team-notes/route"

const url = process.env.DATABASE_URL
const tag = `int-notes-${Date.now()}`
const DAY = 86_400_000
const day = (offset: number) => new Date(`${new Date(Date.now() + offset * DAY).toISOString().slice(0, 10)}T00:00:00Z`)
const linkOf = (who: string) => `${tag}-${who}-personal`

const call = (who: string, method: "GET" | "POST" | "DELETE", body?: unknown) => {
  const req = new Request("http://localhost/x", { method, headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.7" }, ...(body ? { body: JSON.stringify(body) } : {}) })
  const ctx = { params: Promise.resolve({ token: linkOf(who) }) }
  return method === "GET" ? GET(req, ctx) : method === "POST" ? POST(req, ctx) : DELETE(req, ctx)
}

describe.skipIf(!url)("notes between teams on Postgres (#1928)", () => {
  let orgId = ""
  let eventId = ""
  const shifts: Record<string, string> = {}
  const people: Record<string, string> = {}

  const signUp = async (who: string, shift: string, status = "active", over: Record<string, unknown> = {}) => {
    people[who] = (await prisma.volunteer.create({ data: { organizationId: orgId, firstName: who, lastName: "Test", email: `${tag}-${who}@example.org`, ...over } })).id
    await prisma.registration.create({ data: { eventId, shiftId: shifts[shift], volunteerId: people[who], status, source: "public_form", ...registrationToken.data(linkOf(who)) } })
  }

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: tag, slug: tag, timeZone: "UTC" } })).id
    eventId = (await prisma.event.create({ data: { organizationId: orgId, slug: "e", title: "Refuge", startDate: day(-200), endDate: day(200), publicStatus: "published", teamNotesEnabled: true } })).id
    for (const [key, roleName, offset] of [["hier", "Soins", -1], ["demain", "Soins", 1], ["vieux", "Soins", -30], ["bar", "Bar", -1]] as const) {
      shifts[key] = (await prisma.shift.create({ data: { eventId, roleName, label: key, date: day(offset), startTime: "09:00", endTime: "12:00", capacity: 5 } })).id
    }
    await signUp("Lea", "hier")
    await signUp("Marc", "demain")
    await signUp("Ancien", "vieux")
    await signUp("Attente", "demain", "waiting")
    await signUp("Autre", "bar")
    await signUp("Mineur", "hier", "active", { birthDate: day(-365 * 12) })
  })
  afterAll(async () => {
    if (orgId) {
      await prisma.registration.deleteMany({ where: { eventId } })
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.delete({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  it("is not offered on an activity (#2049), and writes nothing even past the route", async () => {
    await prisma.event.update({ where: { id: eventId }, data: { kind: "activite" } })
    try {
      expect(await (await call("Lea", "GET")).json()).toEqual({ available: false })
      expect((await call("Lea", "POST", { shiftId: shifts.hier, text: "Penser au tapis." })).status).toBeGreaterThanOrEqual(400)
      expect(await prisma.teamNote.count({ where: { eventId } })).toBe(0)
    } finally { await prisma.event.update({ where: { id: eventId }, data: { kind: "benevolat" } }) }
  })

  it("passes a note from the team before to the next one, and to nobody else", async () => {
    const note = { shiftId: shifts.hier, text: " Surveiller que le chat mange. " }
    // A double tap makes one note.
    expect((await Promise.all([call("Lea", "POST", note), call("Lea", "POST", note)])).map((r) => r.status)).toEqual([201, 201])
    expect(await prisma.teamNote.count({ where: { eventId } })).toBe(1)

    const next = await (await call("Marc", "GET")).json()
    expect(next.roles).toMatchObject([{ roleName: "Soins", writeShiftId: null, notes: [{ text: "Surveiller que le chat mange.", author: "Lea", mine: false }] }])
    expect(JSON.stringify(next)).not.toContain(people.Lea)
    // Over for more than 7 days, or only on the waiting list: nothing. Another poste: its own notes.
    for (const who of ["Ancien", "Attente"]) expect(await (await call(who, "GET")).json()).toEqual({ available: false })
    expect((await (await call("Autre", "GET")).json()).roles).toMatchObject([{ roleName: "Bar", notes: [] }])
  })

  it("refuses a note from a shift not started, not theirs or empty, and an unknown link", async () => {
    expect((await call("Marc", "POST", { shiftId: shifts.demain, text: "x" })).status).toBe(409)
    const closed = await call("Autre", "POST", { shiftId: shifts.hier, text: "x" })
    expect(closed.status).toBe(409)
    // The code the card has its own text for (#648).
    expect((await closed.json()).code).toBe("closed")
    expect((await call("Lea", "POST", { shiftId: shifts.hier, text: "  " })).status).toBe(422)
    expect((await call("inconnu", "GET")).status).toBe(404)
    expect(await prisma.teamNote.count({ where: { eventId } })).toBe(1)
  })

  it("never names a known minor", async () => {
    expect((await (await call("Mineur", "POST", { shiftId: shifts.hier, text: "Clé rendue." })).json()).signedAs).toBeNull()
    const seen = await (await call("Marc", "GET")).json()
    expect(seen.roles[0].notes[0]).toMatchObject({ text: "Clé rendue.", author: null })
  })

  it("keeps the notes of a renamed poste, and drops those past 90 days from every read", async () => {
    await prisma.shift.updateMany({ where: { eventId, roleName: "Soins" }, data: { roleName: "Soins aux animaux" } })
    expect((await (await call("Marc", "GET")).json()).roles[0]).toMatchObject({ roleName: "Soins aux animaux", notes: [{}, {}] })
    await prisma.teamNote.create({ data: { eventId, shiftId: shifts.vieux, volunteerId: people.Ancien, text: "vieux mot", createdAt: day(-91) } })
    expect((await (await call("Marc", "GET")).json()).roles[0].notes).toHaveLength(2)
    expect((await loadAdminTeamNotes(getOrgClient(orgId), eventId, {}, new Date())).map((n) => n.author)).toEqual(["Mineur Test", "Lea Test"])
    expect(await loadAdminTeamNotes(getOrgClient("another-org"), eventId, {}, new Date())).toEqual([])
  })

  it("shows the organisation's note to the poste, once, and carries it through a rename", async () => {
    const db = getOrgClient(orgId)
    const now = new Date()
    expect(await noteablePostes(db, eventId, {}, now)).toEqual(["Bar", "Soins aux animaux"])
    const input = { roleName: "Bar", text: " Chambre froide réparée. " }
    // A double tap makes one note.
    const sent = await Promise.all([addPosteNote(eventId, input, now), addPosteNote(eventId, input, now)])
    expect(sent.map((r) => r.status).sort()).toEqual(["created", "repeated"])
    const seen = await (await call("Autre", "GET")).json()
    expect(seen.roles[0].notes).toMatchObject([{ text: "Chambre froide réparée.", author: tag, mine: false }])
    expect(JSON.stringify(await (await call("Marc", "GET")).json())).not.toContain("Chambre froide")
    const { id } = await prisma.posteNote.findFirstOrThrow({ where: { eventId } })
    expect(await loadAdminTeamNotes(db, eventId, { roleName: { in: ["Bar"] } }, now)).toMatchObject([{ id, author: tag, byOrganisation: true }])
    // Nobody's link deletes it, and only its organisation reads or deletes it.
    const gone = await call("Autre", "DELETE", { noteId: id })
    expect(gone.status).toBe(404)
    expect((await gone.json()).code).toBe("gone")
    expect(await readPosteNote(getOrgClient("another-org"), eventId, id, now)).toBeNull()
    expect(await deleteAnyNote(getOrgClient("another-org"), eventId, id)).toBe(false)
    await renamePosteNotes(db, eventId, "Bar", "Buvette")
    expect(await readPosteNote(db, eventId, id, now)).toEqual({ roleName: "Buvette", text: "Chambre froide réparée." })
    expect(await readPosteNote(db, eventId, id, new Date(now.getTime() + 91 * DAY))).toBeNull()
    await deletePosteNotes(db, eventId, "Buvette")
    expect(await prisma.posteNote.count({ where: { eventId } })).toBe(0)
  })

  it("refuses the organisation's note on a poste nobody reads any more, with the notes off, or once anonymised", async () => {
    const now = new Date()
    expect((await addPosteNote(eventId, { roleName: "Inconnu", text: "x" }, now)).status).toBe("no_poste")
    expect((await addPosteNote(eventId, { roleName: "Bar", text: "x" }, new Date(now.getTime() + 30 * DAY))).status).toBe("no_poste")
    for (const off of [{ teamNotesEnabled: false }, { personalDataAnonymizedAt: now }]) {
      await prisma.event.update({ where: { id: eventId }, data: off })
      expect((await addPosteNote(eventId, { roleName: "Bar", text: "x" }, now)).status).toBe("off")
      await prisma.event.update({ where: { id: eventId }, data: { teamNotesEnabled: true, personalDataAnonymizedAt: null } })
    }
    expect(await prisma.posteNote.count({ where: { eventId } })).toBe(0)
  })

  it("lets the author alone delete a note, even once the notes are off, when nothing is read or written", async () => {
    const { id } = await prisma.teamNote.findFirstOrThrow({ where: { eventId, volunteerId: people.Lea } })
    expect((await call("Mineur", "DELETE", { noteId: id })).status).toBe(404)
    await prisma.event.update({ where: { id: eventId }, data: { teamNotesEnabled: false } })
    expect(await (await call("Marc", "GET")).json()).toEqual({ available: false })
    expect((await call("Lea", "POST", { shiftId: shifts.hier, text: "encore" })).status).toBe(409)
    expect((await call("Lea", "DELETE", { noteId: id })).status).toBe(200)
    expect(await prisma.teamNote.count({ where: { id } })).toBe(0)
  })

  it("follows the author through a merge, and goes with their data on an erasure", async () => {
    const actor = { type: "admin", id: "adm" } as const
    const person = async (firstName: string) => (await prisma.volunteer.create({ data: { organizationId: orgId, firstName, lastName: "Fusion" } })).id
    const [keep, absorb] = [await person("Garde"), await person("Absorbe")]
    const { id } = await prisma.teamNote.create({ data: { eventId, shiftId: shifts.bar, volunteerId: absorb, text: "Fût changé." } })
    await runMemberMerge(getOrgClient(orgId), orgId, actor, keep, absorb, {})
    expect(await prisma.teamNote.findUnique({ where: { id }, select: { volunteerId: true } })).toEqual({ volunteerId: keep })
    await runMemberErasure(getOrgClient(orgId), orgId, actor, keep)
    expect(await prisma.teamNote.count({ where: { id } })).toBe(0)
  })
})

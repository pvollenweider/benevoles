// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { lockPosteTasks } from "./poste-tasks-server"
import { prisma } from "./prisma"
import type { OrgScopedPrisma } from "./prisma-org"
import { daysAgo, RETENTION_DAYS } from "./retention"
import { isKnownMinor } from "./shift-roster"
import {
  cleanTeamNote, newestNotes, TEAM_NOTE_ACCESS_DAYS, TEAM_NOTES_SHOWN, teamNoteRoles,
  type AdminTeamNote, type TeamNoteRole, type TeamNotesData, type TeamNoteView,
} from "./team-notes"

/**
 * Reads and writes of the notes between teams (#1928), server only. The callers prove who is
 * asking (the personal link, or the organiser's session); the poste always comes from the person's
 * own confirmed shifts, never from the request.
 */

/** Who holds the personal link, on which event. */
export type TeamNoteHolder = {
  volunteerId: string
  eventId: string
  volunteer: { firstName: string; birthDate: Date | null }
  event: { startDate: Date }
  timeZone: string
}

/** The same note sent twice (double tap, retry after a lost answer) is one note. */
const REPEAT_MS = 10 * 60 * 1000

/** An organisers' note, signed with the current name of their association: never a generic word. */
const POSTE_NOTE_SELECT = { id: true, roleName: true, text: true, createdAt: true, event: { select: { organization: { select: { name: true } } } } } as const

/** Newest first; the id settles two notes of the same instant. */
const NEWEST = [{ createdAt: "desc" as const }, { id: "desc" as const }]

type Db = Pick<typeof prisma, "registration">

async function rolesOf(db: Db, h: TeamNoteHolder, now: Date): Promise<TeamNoteRole[]> {
  const rows = await db.registration.findMany({
    where: {
      volunteerId: h.volunteerId, eventId: h.eventId, status: "active",
      // Two days of margin for the zone and a night shift: teamNoteRoles decides on the real end.
      shift: { status: { not: "cancelled" }, date: { gte: daysAgo(now, TEAM_NOTE_ACCESS_DAYS + 2) } },
    },
    select: { shift: { select: { id: true, roleName: true, date: true, startTime: true, endTime: true } } },
  })
  return teamNoteRoles(rows.map((r) => r.shift), now, h.timeZone)
}

/** First name only; null for a known minor, never named to other volunteers (as in the roster, #1068). */
function signature(v: { firstName: string; birthDate: Date | null }, eventStart: Date): string | null {
  return isKnownMinor(v.birthDate, eventStart) ? null : v.firstName.trim() || null
}

export async function readTeamNotes(h: TeamNoteHolder, now: Date): Promise<TeamNotesData> {
  const roles = await rolesOf(prisma, h, now)
  if (roles.length === 0) return { available: false }
  const createdAt = { gte: daysAgo(now, RETENTION_DAYS.teamNote) }
  const latest = { orderBy: NEWEST, take: TEAM_NOTES_SHOWN }
  const notes = await Promise.all(roles.map((role) => Promise.all([
    prisma.teamNote.findMany({
      where: { eventId: h.eventId, shift: { roleName: role.roleName }, createdAt },
      select: { id: true, text: true, createdAt: true, volunteerId: true, volunteer: { select: { firstName: true, birthDate: true } } },
      ...latest,
    }),
    prisma.posteNote.findMany({ where: { eventId: h.eventId, roleName: role.roleName, createdAt }, select: POSTE_NOTE_SELECT, ...latest }),
  ])))
  return {
    available: true,
    signedAs: signature(h.volunteer, h.event.startDate),
    roles: roles.map((role, i) => ({
      ...role,
      notes: newestNotes<TeamNoteView>(
        notes[i][0].map((n) => ({
          id: n.id, text: n.text, createdAt: n.createdAt.toISOString(), mine: n.volunteerId === h.volunteerId,
          author: signature(n.volunteer, h.event.startDate),
        })),
        notes[i][1].map((n) => ({ id: n.id, text: n.text, createdAt: n.createdAt.toISOString(), mine: false, author: n.event.organization.name })),
        TEAM_NOTES_SHOWN,
      ),
    })),
  }
}

/**
 * Leaves a note from one of the person's started shifts. « closed »: that shift is not (or no
 * longer) theirs to write from. The member row is locked meanwhile, so an erasure (#516) running
 * at the same time never leaves a note behind, and two identical sends make one note.
 */
export async function addTeamNote(h: TeamNoteHolder, input: { shiftId: string; text: string }, now: Date): Promise<"created" | "closed"> {
  const text = cleanTeamNote(input.text)
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Volunteer" WHERE id = ${h.volunteerId} AND "erasedAt" IS NULL AND "mergedIntoId" IS NULL FOR UPDATE`
    if (locked.length === 0) return "closed"
    const roles = await rolesOf(tx as unknown as Db, h, now)
    if (!roles.some((r) => r.writeShiftId === input.shiftId)) return "closed"
    const repeated = await tx.teamNote.findFirst({
      where: { shiftId: input.shiftId, volunteerId: h.volunteerId, text, createdAt: { gte: new Date(now.getTime() - REPEAT_MS) } },
      select: { id: true },
    })
    if (!repeated) await tx.teamNote.create({ data: { eventId: h.eventId, shiftId: input.shiftId, volunteerId: h.volunteerId, text } })
    return "created"
  })
}

/** Deletes the person's own note on this event; false when there is none (someone else's included). */
export async function deleteOwnTeamNote(h: Pick<TeamNoteHolder, "volunteerId" | "eventId">, noteId: string): Promise<boolean> {
  return (await prisma.teamNote.deleteMany({ where: { id: noteId, eventId: h.eventId, volunteerId: h.volunteerId } })).count > 0
}

/** Most notes the organisers' section lists. */
export const ADMIN_TEAM_NOTES_MAX = 100

/** The event's notes for its organisers, newest first, on the postes of `shiftWhere` (the « Secteur » filter). */
export async function loadAdminTeamNotes(db: OrgScopedPrisma, eventId: string, shiftWhere: { roleName?: { in: string[] } }, now: Date): Promise<AdminTeamNote[]> {
  const createdAt = { gte: daysAgo(now, RETENTION_DAYS.teamNote) }
  const latest = { orderBy: NEWEST, take: ADMIN_TEAM_NOTES_MAX }
  const [left, shown] = await Promise.all([
    db.teamNote.findMany({
      where: { eventId, shift: shiftWhere, createdAt },
      select: { id: true, text: true, createdAt: true, shift: { select: { roleName: true } }, volunteer: { select: { firstName: true, lastName: true } } },
      ...latest,
    }),
    db.posteNote.findMany({ where: { eventId, ...shiftWhere, createdAt }, select: POSTE_NOTE_SELECT, ...latest }),
  ])
  return newestNotes(
    left.map((n) => ({
      id: n.id, roleName: n.shift.roleName, text: n.text, createdAt: n.createdAt.toISOString(),
      author: `${n.volunteer.firstName} ${n.volunteer.lastName}`.trim(), byOrganisation: false,
    })),
    shown.map(organisationNote),
    ADMIN_TEAM_NOTES_MAX,
  )
}

const organisationNote = (n: { id: string; roleName: string; text: string; createdAt: Date; event: { organization: { name: string } } }): AdminTeamNote =>
  ({ id: n.id, roleName: n.roleName, text: n.text, createdAt: n.createdAt.toISOString(), author: n.event.organization.name, byOrganisation: true })

/** The shifts whose people may still read; two days of margin for the zone and a night shift. */
const readableShifts = (now: Date) => ({ status: { not: "cancelled" }, date: { gte: daysAgo(now, TEAM_NOTE_ACCESS_DAYS + 2) } })

/** The postes an organiser can write to: those with a shift ahead, or over for a few days. */
export async function noteablePostes(db: Pick<OrgScopedPrisma, "shift">, eventId: string, shiftWhere: { roleName?: { in: string[] } }, now: Date): Promise<string[]> {
  const rows = await db.shift.findMany({
    where: { eventId, ...shiftWhere, ...readableShifts(now) },
    select: { roleName: true }, distinct: ["roleName"], orderBy: { roleName: "asc" },
  })
  return rows.map((r) => r.roleName)
}

/**
 * Shows a note of the organisation to a poste. The caller proved the event is its organisation's.
 * Under the event's lock: a rename, a deletion of the poste or the anonymisation never leaves a
 * note behind, and the same note sent twice is one.
 */
export async function addPosteNote(eventId: string, input: { roleName: string; text: string }, now: Date): Promise<{ status: "created" | "repeated"; note: AdminTeamNote } | { status: "off" | "no_poste" }> {
  const text = cleanTeamNote(input.text)
  return prisma.$transaction(async (tx) => {
    await lockPosteTasks(tx, eventId)
    if (!(await tx.event.findFirst({ where: { id: eventId, kind: "benevolat", teamNotesEnabled: true, personalDataAnonymizedAt: null }, select: { id: true } }))) return { status: "off" }
    if (!(await tx.shift.findFirst({ where: { eventId, roleName: input.roleName, ...readableShifts(now) }, select: { id: true } }))) return { status: "no_poste" }
    const repeated = await tx.posteNote.findFirst({
      where: { eventId, roleName: input.roleName, text, createdAt: { gte: new Date(now.getTime() - REPEAT_MS) } },
      select: POSTE_NOTE_SELECT,
    })
    if (repeated) return { status: "repeated", note: organisationNote(repeated) }
    const note = await tx.posteNote.create({ data: { eventId, roleName: input.roleName, text, createdAt: now }, select: POSTE_NOTE_SELECT })
    return { status: "created", note: organisationNote(note) }
  })
}

/** An organiser deletes a note, a volunteer's or the organisation's; false when there is none. */
export async function deleteAnyNote(db: Pick<OrgScopedPrisma, "teamNote" | "posteNote">, eventId: string, noteId: string): Promise<boolean> {
  const where = { id: noteId, eventId }
  return (await db.teamNote.deleteMany({ where })).count > 0 || (await db.posteNote.deleteMany({ where })).count > 0
}

/** The organisation's note an email starts from; null once deleted or expired. Never a volunteer's. */
export async function readPosteNote(db: Pick<OrgScopedPrisma, "posteNote">, eventId: string, noteId: string, now: Date): Promise<{ roleName: string; text: string } | null> {
  return db.posteNote.findFirst({ where: { id: noteId, eventId, createdAt: { gte: daysAgo(now, RETENTION_DAYS.teamNote) } }, select: { roleName: true, text: true } })
}

/** The notes follow a renamed poste, and go with a deleted one, in the caller's transaction. */
export async function renamePosteNotes(tx: Pick<OrgScopedPrisma, "posteNote">, eventId: string, from: string, to: string): Promise<void> {
  await tx.posteNote.updateMany({ where: { eventId, roleName: from }, data: { roleName: to } })
}
export async function deletePosteNotes(tx: Pick<OrgScopedPrisma, "posteNote">, eventId: string, roleName: string): Promise<void> {
  await tx.posteNote.deleteMany({ where: { eventId, roleName } })
}

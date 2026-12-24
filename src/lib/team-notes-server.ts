// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "./prisma"
import type { OrgScopedPrisma } from "./prisma-org"
import { daysAgo, RETENTION_DAYS } from "./retention"
import { isKnownMinor } from "./shift-roster"
import {
  cleanTeamNote, TEAM_NOTE_ACCESS_DAYS, TEAM_NOTES_SHOWN, teamNoteRoles,
  type AdminTeamNote, type TeamNoteRole, type TeamNotesData,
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
  const notes = await Promise.all(roles.map((role) => prisma.teamNote.findMany({
    where: { eventId: h.eventId, shift: { roleName: role.roleName }, createdAt: { gte: daysAgo(now, RETENTION_DAYS.teamNote) } },
    select: { id: true, text: true, createdAt: true, volunteerId: true, volunteer: { select: { firstName: true, birthDate: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: TEAM_NOTES_SHOWN,
  })))
  return {
    available: true,
    signedAs: signature(h.volunteer, h.event.startDate),
    roles: roles.map((role, i) => ({
      ...role,
      notes: notes[i].map((n) => ({
        id: n.id, text: n.text, createdAt: n.createdAt.toISOString(), mine: n.volunteerId === h.volunteerId,
        author: signature(n.volunteer, h.event.startDate),
      })),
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
  const rows = await db.teamNote.findMany({
    where: { eventId, shift: shiftWhere, createdAt: { gte: daysAgo(now, RETENTION_DAYS.teamNote) } },
    select: { id: true, text: true, createdAt: true, shift: { select: { roleName: true } }, volunteer: { select: { firstName: true, lastName: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: ADMIN_TEAM_NOTES_MAX,
  })
  return rows.map((n) => ({
    id: n.id, roleName: n.shift.roleName, text: n.text, createdAt: n.createdAt.toISOString(),
    author: `${n.volunteer.firstName} ${n.volunteer.lastName}`.trim(),
  }))
}

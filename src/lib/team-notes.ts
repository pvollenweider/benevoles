// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Notes between the successive teams of a poste (#1928): « Plus de lait, commande passée pour
 * jeudi. » Off by default, per event (Event.teamNotesEnabled).
 *
 * Who reads: a volunteer with a confirmed place on the poste, on a shift ahead or over for less
 * than TEAM_NOTE_ACCESS_DAYS, and the organisers. Never the public page, never the whole
 * organisation. Who writes: the same volunteer once their shift has started, from that shift.
 * Read when you come: nothing is ever sent. The organisers can also show a note to a poste, signed
 * with the name of their association and naming nobody (PosteNote), and reuse that text in an email they send
 * themselves; a volunteer's note never offers it. The author and the organisers can delete a note; every
 * note goes after RETENTION_DAYS.teamNote (src/lib/retention.ts).
 *
 * Pure and client-safe (no Prisma): team-notes-server.ts loads, these functions decide.
 */

import { currentLocale, isFrench } from "@/i18n/current"
import type { MomentTexts } from "@/lib/cancel-deadline"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { shiftEndsAt, shiftStartsAt } from "./cancel-deadline"

type WriteMessageTexts = ReturnType<typeof useTranslations<"writeMessage">>

export const TEAM_NOTE_MAX = 500
/** How long after the end of a shift its people still read and write the poste's notes. */
export const TEAM_NOTE_ACCESS_DAYS = 7
/** Notes shown per poste on the volunteer's page, newest first. */
export const TEAM_NOTES_SHOWN = 10

const DAY_MS = 24 * 60 * 60 * 1000

export type TeamNoteShift = { id: string; roleName: string; date: Date | string; startTime: string; endTime: string }

/** A poste whose notes the person reads; `writeShiftId`: the started shift a note is left from, or null. */
export type TeamNoteRole = { roleName: string; writeShiftId: string | null }

/**
 * The postes of these confirmed shifts, one entry each: those one can write on first, then by the
 * date of their shifts. With several started shifts on a poste, the note is left from the latest.
 */
export function teamNoteRoles(shifts: readonly TeamNoteShift[], now: Date, timeZone: string): TeamNoteRole[] {
  const open = shifts
    .map((s) => ({ s, start: shiftStartsAt(s, timeZone).getTime(), end: shiftEndsAt(s, timeZone).getTime() }))
    .filter(({ end }) => end + TEAM_NOTE_ACCESS_DAYS * DAY_MS > now.getTime())
    .sort((a, b) => a.start - b.start || a.s.id.localeCompare(b.s.id))
  const roles = new Map<string, TeamNoteRole>()
  for (const { s, start } of open) {
    const role = roles.get(s.roleName) ?? { roleName: s.roleName, writeShiftId: null }
    if (start <= now.getTime()) role.writeShiftId = s.id
    roles.set(s.roleName, role)
  }
  const list = [...roles.values()]
  return [...list.filter((r) => r.writeShiftId), ...list.filter((r) => !r.writeShiftId)]
}

/** The text as stored: line ends unified, no run of blank lines, no space around. */
export function cleanTeamNote(raw: string): string {
  return raw.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
}

export type TeamNoteProblem = "empty" | "too_long"

export function teamNoteProblem(raw: string): TeamNoteProblem | null {
  const text = cleanTeamNote(raw)
  if (!text) return "empty"
  return text.length > TEAM_NOTE_MAX ? "too_long" : null
}

/** One note as the volunteer's page shows it; `author` null: not named (under 18). */
export type TeamNoteView = { id: string; text: string; author: string | null; createdAt: string; mine: boolean }
export type TeamNotesRoleView = TeamNoteRole & { notes: TeamNoteView[] }

/** What GET /api/public/registrations/[token]/team-notes answers. */
export type TeamNotesData = { available: false } | { available: true; signedAs: string | null; roles: TeamNotesRoleView[] }

/** One note as the organisers see it; `byOrganisation`: theirs, which can be reused in an email. */
export type AdminTeamNote = { id: string; roleName: string; text: string; author: string; createdAt: string; byOrganisation: boolean }

/** Two lists of notes as one, newest first, `max` at most. */
export function newestNotes<T extends { id: string; createdAt: string }>(a: readonly T[], b: readonly T[], max: number): T[] {
  return [...a, ...b].sort((x, y) => y.createdAt.localeCompare(x.createdAt) || y.id.localeCompare(x.id)).slice(0, max)
}

/**
 * « Envoyer par email » (#1928): what the message form starts from. `gone`: the note was deleted or
 * has expired. A poste that no longer has a shift leaves the audience unchosen: never everyone.
 */
export type NoteMessage = { gone: true } | { gone: false; roleName: string; subject: string; message: string; posteGone: boolean }

export function noteMessage(t: WriteMessageTexts, note: { roleName: string; text: string } | null, roles: readonly string[], subjectMax: number): NoteMessage {
  if (!note) return { gone: true }
  const named = t("noteSubject.poste", { role: note.roleName })
  return {
    gone: false, roleName: note.roleName, message: note.text, posteGone: !roles.includes(note.roleName),
    subject: named.length > subjectMax ? t("noteSubject.team") : named,
  }
}

/** The message page opened from a note: its id only, never its text, goes in the address. */
export function noteMessageHref(eventId: string, noteId: string): string {
  return `/admin/events/${encodeURIComponent(eventId)}/message?mot=${encodeURIComponent(noteId)}#message-write`
}

/** The organisers' notes by poste, in the notes' order (newest first). */
export function groupTeamNotes(notes: readonly AdminTeamNote[]): { roleName: string; notes: AdminTeamNote[] }[] {
  const groups = new Map<string, AdminTeamNote[]>()
  for (const n of notes) groups.set(n.roleName, [...(groups.get(n.roleName) ?? []), n])
  return [...groups].map(([roleName, list]) => ({ roleName, notes: list }))
}

/** « mardi 5 janvier à 14h05 », in the organisation's zone. */
export function teamNoteWhen(t: MomentTexts, createdAt: string, timeZone: string): string {
  const at = new Date(createdAt)
  const day = dateText(at, currentLocale(), { timeZone, weekday: "long", day: "numeric", month: "long" })
  const clock = dateText(at, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
  const time = isFrench() ? clock.replace(":", "h") : clock
  return t("moment", { day, time })
}

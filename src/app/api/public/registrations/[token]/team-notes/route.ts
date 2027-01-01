// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { volunteeringOnly } from "@/lib/event-kind"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { orgTimeZone } from "@/lib/time-zone"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed, type TokenUse } from "@/lib/token-rate-limit"
import { registrationToken } from "@/lib/token-vault"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { TEAM_NOTE_MAX, teamNoteProblem } from "@/lib/team-notes"
import { addTeamNote, deleteOwnTeamNote, readTeamNotes, type TeamNoteHolder } from "@/lib/team-notes-server"
import { refused } from "@/lib/route-replies"
import { readerTexts } from "@/i18n/current"
import frTeamNotes from "../../../../../../../messages/fr/personal/team-notes.json"
import enTeamNotes from "../../../../../../../messages/en/personal/team-notes.json"

/**
 * The notes between teams (#1928) of a personal link: GET the notes of the holder's postes, POST
 * one from a started shift, DELETE one's own. Nothing unless the event has the setting on; the
 * rules are in src/lib/team-notes.ts. Private, never cached; same lookup limits as the page.
 */

const NO_STORE = { "Cache-Control": "private, no-store" }
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })
const tooManyAttempts = () => json(refused("tooManyHour"), 429)
const invalid = () => json(refused("invalid"), 400)

async function resolve(req: Request, token: string, use: TokenUse): Promise<{ response: NextResponse } | { holder: TeamNoteHolder; open: boolean }> {
  if (await tokenLookupsBlocked(req)) return { response: tooManyAttempts() }
  const row = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: { in: [...LIVE_STATUSES] } },
    select: {
      volunteerId: true,
      eventId: true,
      volunteer: { select: { firstName: true, birthDate: true, erasedAt: true, mergedIntoId: true } },
      event: { select: { kind: true, teamNotesEnabled: true, personalDataAnonymizedAt: true, startDate: true, organization: { select: { timeZone: true, ...ORG_LIFECYCLE_SELECT } } } },
    },
  })
  if (!row) {
    await recordTokenMiss(req)
    return { response: json(refused("notFound"), 404) }
  }
  if (!orgLinksOpen(row.event.organization)) return { response: orgUnavailableResponse() }
  if (!(await tokenUseAllowed(token, use))) return { response: tooManyAttempts() }
  return {
    holder: { volunteerId: row.volunteerId, eventId: row.eventId, volunteer: row.volunteer, event: row.event, timeZone: orgTimeZone(row.event.organization) },
    open: volunteeringOnly(row.event, row.event.teamNotesEnabled) && !row.event.personalDataAnonymizedAt && !row.volunteer.erasedAt && !row.volunteer.mergedIntoId,
  }
}

type Ctx = { params: Promise<{ token: string }> }

export async function GET(req: Request, { params }: Ctx) {
  const resolved = await resolve(req, (await params).token, "teamNotes")
  if ("response" in resolved) return resolved.response
  return json(resolved.open ? await readTeamNotes(resolved.holder, new Date()) : { available: false })
}

const postSchema = z.object({ shiftId: z.string().min(1).max(100), text: z.string().max(5000) })

export async function POST(req: Request, { params }: Ctx) {
  const parsed = postSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return invalid()
  const problem = teamNoteProblem(parsed.data.text)
  if (problem) return json({ error: readerTexts({ fr: frTeamNotes, en: enTeamNotes }).error[problem].replace("{max}", String(TEAM_NOTE_MAX)), code: problem }, 422)
  const resolved = await resolve(req, (await params).token, "teamNote")
  if ("response" in resolved) return resolved.response
  const now = new Date()
  const result = resolved.open ? await addTeamNote(resolved.holder, parsed.data, now) : "closed"
  if (result === "closed") return json({ error: readerTexts({ fr: frTeamNotes, en: enTeamNotes }).error.closed, code: "closed" }, 409)
  return json(await readTeamNotes(resolved.holder, now), 201)
}

const deleteSchema = z.object({ noteId: z.string().min(1).max(100) })

/** One's own note, whatever the event's setting: taking back what one wrote never waits on it. */
export async function DELETE(req: Request, { params }: Ctx) {
  const parsed = deleteSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return invalid()
  const resolved = await resolve(req, (await params).token, "teamNote")
  if ("response" in resolved) return resolved.response
  if (!(await deleteOwnTeamNote(resolved.holder, parsed.data.noteId))) return json({ error: readerTexts({ fr: frTeamNotes, en: enTeamNotes }).error.gone, code: "gone" }, 404)
  return json(resolved.open ? await readTeamNotes(resolved.holder, new Date()) : { available: false })
}

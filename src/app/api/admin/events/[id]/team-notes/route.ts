// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { notFoundResponse, validationError } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { teamNoteProblem } from "@/lib/team-notes"
import { POSTE_NOTE_ERRORS } from "@/lib/team-notes-copy"
import { addPosteNote } from "@/lib/team-notes-server"

/**
 * An organiser shows a note to the team of a poste (#1928), signed with the association's name. Nothing is
 * sent. The event log keeps the poste, never the text.
 */

const postSchema = z.object({ roleName: z.string().min(1).max(200), text: z.string().max(5000) })

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id } = await params
  const event = await guard.db.event.findFirst({ where: { id }, select: { id: true } })
  if (!event) return notFoundResponse()
  const parsed = postSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return validationError(parsed.error)
  const problem = teamNoteProblem(parsed.data.text)
  if (problem) return NextResponse.json({ error: POSTE_NOTE_ERRORS[problem], code: problem }, { status: 422 })
  const result = await addPosteNote(event.id, parsed.data, new Date())
  if (!("note" in result)) return NextResponse.json({ error: POSTE_NOTE_ERRORS[result.status], code: result.status }, { status: 409 })
  if (result.status === "created") {
    await logEvent({
      eventId: event.id, actor: adminActor(guard.session), action: "teamnote.created", entityType: "Event", entityId: event.id,
      changes: { roleName: { from: null, to: result.note.roleName } },
    })
  }
  return NextResponse.json({ note: result.note }, { status: 201 })
}

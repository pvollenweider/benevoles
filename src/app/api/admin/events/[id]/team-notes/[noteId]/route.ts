// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { deleteAnyNote } from "@/lib/team-notes-server"

const say = frenchAnswers("registrationAnswers")

/**
 * An organiser deletes a note left between teams, or shown by the organisation (#1928). Org-scoped: another organisation's note,
 * or one of another event, is « not found ». The event log says that a note went, never its text.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; noteId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id: eventId, noteId } = await params
  if (!(await deleteAnyNote(guard.db, eventId, noteId))) return notFoundResponse(say("noteGone"))
  await logEvent({ eventId, actor: adminActor(guard.session), action: "teamnote.deleted", entityType: "Event", entityId: eventId })
  return NextResponse.json({ success: true })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { DRAFT_GONE } from "@/lib/message-draft-consume"

/**
 * DELETE /api/admin/events/[id]/assistant-drafts/[draftId] (#1742, lot 4): discards a message draft
 * an assistant prepared. Through the organisation-scoped client, on this event only: a draft of
 * another event or organisation, already sent or already discarded, answers 409 the same way.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; draftId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard
  const { id, draftId } = await params

  const { count } = await db.mcpMessageDraft.deleteMany({ where: { id: draftId, eventId: id } })
  if (count === 0) return NextResponse.json({ error: DRAFT_GONE() }, { status: 409 })

  await logEvent({ eventId: id, actor: adminActor(guard.session), action: "message.draft_discarded", entityType: "McpMessageDraft", entityId: draftId })
  return NextResponse.json({ discarded: true })
}

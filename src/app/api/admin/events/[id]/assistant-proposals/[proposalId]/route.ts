// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor } from "@/lib/event-log"
import { PROPOSAL_GONE, rejectProposal } from "@/lib/mcp-change-apply"

/** Rejects event changes an MCP assistant proposed (#1742, lot 5a): deleted, nothing changes in the event. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; proposalId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id, proposalId } = await params
  const done = await rejectProposal(guard.db, { organizationId: guard.organizationId, eventId: id, proposalId, actor: adminActor(guard.session) })
  if (!done) return NextResponse.json({ error: PROPOSAL_GONE() }, { status: 409 })
  return NextResponse.json({ rejected: true })
}

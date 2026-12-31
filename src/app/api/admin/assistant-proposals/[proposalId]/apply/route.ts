// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor } from "@/lib/event-log"
import { applyProposal, ProposalApplyError } from "@/lib/mcp-change-apply"
import { ScheduleEditRefusalError } from "@/lib/workload-guard"
import { scheduleEditRefusalBody } from "@/lib/workload-answer"

const common = frenchAnswers("commonAnswers")

/**
 * Applies a new event an MCP assistant proposed (#1742, lot 5b): the organiser confirms the revision
 * and digest the review page showed; the event is created as a draft with its sectors and shifts,
 * all or nothing (src/lib/mcp-change-apply.ts). 409 when the proposal is gone, revised, or no longer
 * holds. Nobody is signed up yet, so there is nobody to notify.
 */

const schema = z.object({
  revision: z.number().int().min(1),
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  notify: z.boolean(),
}).strict()

export async function POST(req: Request, { params }: { params: Promise<{ proposalId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { proposalId } = await params
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: common("invalidData") }, { status: 400 })

  try {
    // The organisation's client: inside its transaction the ownership checks see the event created
    // a moment before (#1848), so the new event's shifts pass the same checks as any other write.
    const result = await applyProposal(guard.db, { organizationId: guard.organizationId, eventId: null, proposalId, ...parsed.data, notify: false, actor: adminActor(guard.session) })
    return NextResponse.json(result)
  } catch (e) {
    if (e instanceof ProposalApplyError) return NextResponse.json({ error: e.message, details: e.details }, { status: e.status })
    if (e instanceof ScheduleEditRefusalError) return NextResponse.json(scheduleEditRefusalBody(e.refusals, e.cause), { status: 409 })
    throw e
  }
}

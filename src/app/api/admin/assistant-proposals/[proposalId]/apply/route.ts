// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { requireOrgSession } from "@/lib/auth-guard"
// eslint-disable-next-line no-restricted-imports -- creating a new event with its shifts in one transaction: the org-scoped client checks the event outside it (see POST below)
import { prisma } from "@/lib/prisma"
import { adminActor } from "@/lib/event-log"
import { touchOrgActivity } from "@/lib/org-activity"
import { applyProposal, ProposalApplyError } from "@/lib/mcp-change-apply"
import { scheduleEditRefusalBody, ScheduleEditRefusalError } from "@/lib/workload-guard"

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
  if (!parsed.success) return NextResponse.json({ error: "Données invalides." }, { status: 400 })

  try {
    // The base client, not guard.db: the org-scoped client checks a new shift's event outside the
    // transaction (src/lib/prisma-org.ts, assertEventsOwned), where the event created a moment before
    // in the same transaction does not exist yet, so every new event with shifts failed (staging
    // trial, 17 December 2026). Still one organisation: the proposal is read by organizationId, the
    // event is created with it, and a new-event proposal may only create rows of that new event
    // (checkNewEvent refuses any existing shift, sector or question).
    const result = await applyProposal(prisma, { organizationId: guard.organizationId, eventId: null, proposalId, ...parsed.data, notify: false, actor: adminActor(guard.session) })
    // What the org-scoped client does on every write (#811), skipped with the base client.
    void touchOrgActivity(guard.organizationId)
    return NextResponse.json(result)
  } catch (e) {
    if (e instanceof ProposalApplyError) return NextResponse.json({ error: e.message, details: e.details }, { status: e.status })
    if (e instanceof ScheduleEditRefusalError) return NextResponse.json(scheduleEditRefusalBody(e.refusals, e.cause), { status: 409 })
    throw e
  }
}

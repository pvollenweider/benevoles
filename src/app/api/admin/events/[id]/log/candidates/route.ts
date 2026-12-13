// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { listReplayCandidates, listStoryCandidates } from "@/lib/event-log-read"
import { orgTimeZone } from "@/lib/time-zone"

/**
 * Lets the Replay/Récit tabs be usable on their own, not just reachable via a row's button in
 * Explorer: ?kind=replay lists entities with more than one log entry (worth stepping through),
 * ?kind=story lists actual causal chains (an entry that caused at least one other) — a single
 * isolated entry is neither.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id: eventId } = await params
  const event = await db.event.findFirst({ where: { id: eventId }, select: { id: true, organization: { select: { timeZone: true } } } })
  if (!event) return notFoundResponse()

  const kind = new URL(req.url).searchParams.get("kind")
  if (kind === "story") {
    return NextResponse.json({ candidates: await listStoryCandidates(eventId, orgTimeZone(event.organization)) })
  }
  return NextResponse.json({ candidates: await listReplayCandidates(eventId) })
}

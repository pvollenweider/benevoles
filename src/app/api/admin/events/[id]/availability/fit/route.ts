// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { loadPersonFits } from "@/lib/availability-assist-data"
import { MANUAL_ADD_MAX_SHIFTS } from "@/lib/manual-add-notice"

const say = frenchAnswers("eventAnswers")


/**
 * One person's dated availability for the shifts chosen in the manual add form (#1146, lot B), for
 * the organisers: each shift's fit and, when the person said they are not available then, the key
 * of the acknowledgement to send with the addition. Event and person of this organisation only;
 * an event without the option answers `inUse: false`.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id } = await params
  const url = new URL(req.url)
  const volunteerId = url.searchParams.get("volunteerId") ?? ""
  const shiftIds = [...new Set(url.searchParams.getAll("shiftId").filter(Boolean))]
  if (!volunteerId || shiftIds.length === 0 || shiftIds.length > MANUAL_ADD_MAX_SHIFTS) return NextResponse.json({ error: say("availability.fit") }, { status: 400 })
  const result = await loadPersonFits(guard.db, id, volunteerId, shiftIds)
  if (!result) return notFoundResponse()
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } })
}

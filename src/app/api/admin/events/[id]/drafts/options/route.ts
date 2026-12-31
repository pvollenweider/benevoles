// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { loadDraftOptions } from "@/lib/draft-board-data"

const say = frenchAnswers("eventAnswers")

/**
 * GET /api/admin/events/[id]/drafts/options?volunteerId=…&date=YYYY-MM-DD (#1146, lot C): the
 * shifts of that date for that person, each with their availability, the acknowledgement key when
 * one is needed, places and what the workload protection would say once published. Organisers
 * only; private.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id } = await params
  const url = new URL(req.url)
  const volunteerId = url.searchParams.get("volunteerId") ?? ""
  const date = url.searchParams.get("date") ?? ""
  if (!volunteerId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: say("drafts.options") }, { status: 400 })
  const result = await loadDraftOptions(guard.db, id, volunteerId, date)
  if (!result) return notFoundResponse()
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } })
}

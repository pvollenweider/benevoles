// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { requireOrgSession } from "@/lib/auth-guard"
import { notFoundResponse } from "@/lib/api-error"
import { orgTimeZone } from "@/lib/time-zone"
import { endAbsence } from "@/lib/volunteer-absence-server"

/**
 * Ends a member's absence from the organisation side (#1923, lot 5c): one not started is deleted,
 * one under way ends yesterday. Scoped to the session's organisation: the absence id is only read
 * with (member, organisation), so another organisation's absence is « not found ».
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; absenceId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id: memberId, absenceId } = await params
  const org = await guard.db.organization.findUnique({ where: { id: guard.organizationId }, select: { timeZone: true } })
  const ended = await endAbsence(
    { volunteerId: memberId, organizationId: guard.organizationId }, absenceId, orgTimeZone(org), new Date(),
    { type: "admin", id: guard.session.user?.id ?? "" },
  )
  if (!ended) return notFoundResponse("Absence introuvable ou déjà terminée.")
  return NextResponse.json({ success: true })
}

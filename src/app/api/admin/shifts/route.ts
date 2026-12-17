// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { validationError } from "@/lib/api-error"
import { createdShiftChanges, shiftCreateProblem, shiftCreateSchema as schema, writeNewShift } from "@/lib/shift-create"

export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return validationError(parsed.error, { useIssueMessage: true })
  }

  const data = parsed.data
  // The checks, the poste's settings and the sector live in src/lib/shift-create.ts, shared with the
  // changes an assistant proposes (#1742, lot 5). With a sector chosen, the shift is written in the
  // transaction that checks the sector under its locks.
  const problem = await shiftCreateProblem(db, guard.organizationId, data)
  if (problem) return NextResponse.json({ error: problem.error, ...(problem.field ? { field: problem.field } : {}) }, { status: problem.status })
  const outcome = data.sectorId === undefined
    ? await writeNewShift(db, guard.organizationId, data)
    : await db.$transaction((tx) => writeNewShift(tx, guard.organizationId, data))
  if (!outcome.ok) return NextResponse.json({ error: outcome.error, ...(outcome.field ? { field: outcome.field } : {}) }, { status: outcome.status })

  await logEvent({
    eventId: data.eventId,
    actor: adminActor(guard.session),
    action: "shift.created",
    entityType: "Shift",
    entityId: outcome.shift.id,
    changes: createdShiftChanges(data, outcome.sectorName),
  })

  return NextResponse.json(outcome.shift, { status: 201 })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { NOTIFIED_COMMITTED_STATUSES } from "@/lib/registration-capacity"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { cancelShift } from "@/lib/shift-cancel"
import { deliverAfterResponse, enqueueNotifications } from "@/lib/notifications/outbox"
import { notFoundResponse, validationError } from "@/lib/api-error"
import { ScheduleEditRefusalError } from "@/lib/workload-guard"
import { scheduleEditRefusalBody } from "@/lib/workload-answer"
import { SHIFT_BEFORE_UPDATE_INCLUDE, shiftUpdateProblem, shiftUpdateSchema as schema, updateShiftInTx, type ShiftBeforeUpdate } from "@/lib/shift-update"

const say = frenchAnswers("planningAnswers")

/** A field sent unchanged (the timeline sends the label with every edit). */
function sameValue(next: unknown, stored: unknown): boolean {
  if (stored instanceof Date) return typeof next === "string" && stored.toISOString().slice(0, 10) === next
  return (next ?? null) === (stored ?? null)
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return validationError(parsed.error, { useIssueMessage: true })
  }

  const before = await db.shift.findFirst({ where: { id }, include: SHIFT_BEFORE_UPDATE_INCLUDE }) as ShiftBeforeUpdate | null
  if (!before) return notFoundResponse()
  // The checks, the write and its notifications live in src/lib/shift-update.ts, shared with the
  // changes an assistant proposes (#1742, lot 5).
  const { notifyVolunteers, ...rest } = parsed.data
  const problem = await shiftUpdateProblem(db, before, rest)
  if (problem) return NextResponse.json({ error: problem.error, ...(problem.field ? { field: problem.field } : {}) }, { status: problem.status })

  // Cancelling by the status (AUTHZ-15): the same cancellation as « Supprimer » (registrations and
  // pending requests cancelled, swaps ended, a published event left with no shift back to draft),
  // the people registered emailed unless the organiser chose not to. Alone: a cancellation is
  // never mixed with other changes. Reopening later gives no place back (« Rétablir » does).
  if (rest.status === "cancelled" && before.status !== "cancelled") {
    const others = (Object.keys(rest) as (keyof typeof rest)[]).filter((k) => k !== "status" && rest[k] !== undefined && !sameValue(rest[k], before[k as keyof typeof before]))
    if (others.length > 0) return NextResponse.json({ error: say("shift.cancelAlone") }, { status: 400 })
    const shift = await db.shift.findFirst({
      where: { id },
      include: {
        event: { select: { id: true, title: true, slug: true, organizationId: true, organization: { select: { slug: true } } } },
        registrations: { where: { status: { in: [...NOTIFIED_COMMITTED_STATUSES] } }, include: { volunteer: true } },
      },
    })
    if (!shift) return notFoundResponse()
    const result = await cancelShift(shift, adminActor(guard.session), { notify: notifyVolunteers !== false })
    return NextResponse.json({ ...shift, registrations: undefined, event: undefined, status: "cancelled", ...result })
  }

  // The update and its notifications commit together (#352): volunteers are never left
  // unaware of a schedule change that was saved.
  let saved
  try {
    saved = await db.$transaction(async (tx) => {
      const { after, payloads, changes } = await updateShiftInTx(tx, before, rest, { actor: adminActor(guard.session), notify: notifyVolunteers !== false, read: db })
      return { after, changes, outboxIds: await enqueueNotifications(payloads, tx, { organizationId: before.event.organizationId }), notified: payloads.length }
    })
  } catch (e) {
    if (e instanceof ScheduleEditRefusalError) return NextResponse.json(scheduleEditRefusalBody(e.refusals, e.cause), { status: 409 })
    throw e
  }
  const { after, outboxIds, notified, changes: shiftChanges } = saved

  if (shiftChanges) {
    await logEvent({
      eventId: before.event.id,
      actor: adminActor(guard.session),
      action: "shift.updated",
      entityType: "Shift",
      entityId: id,
      changes: shiftChanges,
    })
  }
  deliverAfterResponse(outboxIds)

  return NextResponse.json({ ...after, notified })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id } = await params

  const shift = await db.shift.findFirst({
    where: { id },
    include: {
      event: { select: { id: true, title: true, slug: true, organizationId: true, organization: { select: { slug: true } } } },
      // Pending requests (#484) are cancelled and told too: they held a spot on this shift.
      registrations: { where: { status: { in: [...NOTIFIED_COMMITTED_STATUSES] } }, include: { volunteer: true } },
    },
  })
  if (!shift) return notFoundResponse()

  const result = await cancelShift(shift, adminActor(guard.session))

  return NextResponse.json({ success: true, ...result })
}

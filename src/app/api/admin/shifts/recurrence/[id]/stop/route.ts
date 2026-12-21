// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { civilDateSchema } from "@/lib/civil-date"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { notFoundResponse, validationError } from "@/lib/api-error"
import { BOOKED_STATUSES, NOTIFIED_COMMITTED_STATUSES, lockShifts } from "@/lib/registration-capacity"
import { cancelShift } from "@/lib/shift-cancel"
import { addDays } from "@/lib/shift-series"
import { planStop } from "@/lib/shift-recurrence"
import { stopSeriesWithRule } from "@/lib/registration-series-rule"
import { loadRuleShifts, RULE_SHIFT_ORDER, RULE_SHIFT_SELECT, toRuleShifts } from "@/lib/shift-recurrence-data"

const schema = z.object({
  from: civilDateSchema,
  /** Cancel the dates that have people too, telling them. Without it, those dates are only listed. */
  confirm: z.boolean().optional(),
})

/**
 * Stops a recurring permanence from a date on (#866). Never removes anyone silently: dates that
 * never had anyone are deleted, dates with only cancelled registrations are cancelled, and dates
 * with people are listed (409) until the organizer confirms; then they are cancelled and their
 * volunteers told, as for a single shift.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard
  const { id } = await params

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })
  const { from, confirm } = parsed.data

  const loaded = await loadRuleShifts(db, id)
  if (!loaded) return notFoundResponse("Permanence introuvable")
  const { rule, shifts } = loaded
  const plan = planStop(shifts, from)
  if (plan.remove.length + plan.cancelQuiet.length + plan.withPeople.length === 0) {
    return NextResponse.json({ error: "Aucune date de cette permanence à partir de ce jour." }, { status: 400 })
  }
  if (plan.withPeople.length > 0 && !confirm) {
    return NextResponse.json({
      error: `${plan.withPeople.length} date${plan.withPeople.length > 1 ? "s ont" : " a"} déjà des inscrits.`,
      withPeople: plan.withPeople.map((s) => ({ date: s.date, startTime: s.startTime, committed: s.committed })),
    }, { status: 409 })
  }

  const ruleEnds = from <= rule.fromDate.toISOString().slice(0, 10)
  const confirmed = new Set(plan.withPeople.map((s) => s.id))
  let outcome: { applied: ReturnType<typeof planStop>; silent: { id: string; status: string; shiftId: string }[]; unpublished: boolean; seriesStopped: number }
  try {
    outcome = await db.$transaction(async (tx) => {
      // The plan again, under the shifts' lock (#1787): a sign-up or a draft made since the reading
      // above is seen, so an empty date is never deleted with someone on it. A date that got people
      // the organiser did not confirm stops the whole change.
      await lockShifts(tx, shifts.map((s) => s.id))
      const applied = planStop(toRuleShifts(await tx.shift.findMany({ where: { recurrenceId: id }, select: RULE_SHIFT_SELECT, orderBy: RULE_SHIFT_ORDER })), from)
      if (applied.withPeople.some((s) => !confirmed.has(s.id))) throw new RuleChangedError()
      await tx.shift.deleteMany({ where: { id: { in: applied.remove } } })
      await tx.shift.updateMany({ where: { id: { in: applied.cancelQuiet } }, data: { status: "cancelled" } })
      // The waitlist and a pending offer of a date cancelled quietly end with it, like a cancelled
      // shift (#1784): no mission was confirmed to them, so nobody is emailed.
      const silent = applied.cancelQuiet.length > 0
        ? await tx.registration.findMany({ where: { shiftId: { in: applied.cancelQuiet }, status: { in: [...BOOKED_STATUSES] } }, select: { id: true, status: true, shiftId: true } })
        : []
      if (silent.length > 0) {
        await tx.registration.updateMany({
          where: { id: { in: silent.map((r) => r.id) } },
          data: { status: "cancelled", waitingPosition: null, waitingOfferedAt: null, waitingExpiresAt: null },
        })
      }
      // The series following this permanence (#1921) stop with it, under the same shifts' lock as
      // their production, before the rule goes (its deletion would only unlink them).
      const seriesStopped = await stopSeriesWithRule(tx, { ruleId: id, from, ruleEnds, now: new Date() })
      if (ruleEnds) await tx.shiftRecurrence.delete({ where: { id } })
      else await tx.shiftRecurrence.update({ where: { id }, data: { untilDate: new Date(addDays(from, -1)) } })
      // As for a cancelled shift: a published event never stays open on no shift at all. Dates
      // with people are cancelled below (cancelShift does the same check for the last one).
      if (applied.withPeople.length > 0) return { applied, silent, unpublished: false, seriesStopped }
      const remaining = await tx.shift.count({ where: { eventId: rule.eventId, status: { not: "cancelled" } } })
      if (remaining > 0) return { applied, silent, unpublished: false, seriesStopped }
      const { count } = await tx.event.updateMany({ where: { id: rule.eventId, publicStatus: "published" }, data: { publicStatus: "draft" } })
      return { applied, silent, unpublished: count > 0, seriesStopped }
    })
  } catch (e) {
    if (e instanceof RuleChangedError) return NextResponse.json({ error: RULE_CHANGED_ERROR, code: "rule_changed" }, { status: 409 })
    throw e
  }
  const { applied: done, silent, unpublished, seriesStopped } = outcome

  const actor = adminActor(guard.session)
  const stopLogId = await logEvent({
    eventId: rule.eventId,
    actor,
    action: "recurrence.stopped",
    entityType: "ShiftRecurrence",
    entityId: id,
    changes: {
      from: { from: null, to: from },
      removed: { from: null, to: done.remove.length },
      cancelled: { from: null, to: done.cancelQuiet.length + done.withPeople.length },
      ...(seriesStopped > 0 ? { seriesStopped: { from: null, to: seriesStopped } } : {}),
    },
  })
  if (unpublished) {
    await logEvent({
      eventId: rule.eventId, actor, action: "event.unpublished", entityType: "Event", entityId: rule.eventId,
      changes: { publicStatus: { from: "published", to: "draft" } }, causedByLogId: stopLogId ?? undefined,
    })
  }

  for (const reg of silent) {
    await logEvent({
      eventId: rule.eventId, actor, action: "registration.cancelled", entityType: "Registration", entityId: reg.id,
      changes: { status: { from: reg.status, to: "cancelled" }, shiftId: { from: reg.shiftId, to: reg.shiftId } },
      causedByLogId: stopLogId ?? undefined,
    })
  }

  let notified = 0
  for (const s of done.withPeople) {
    const shift = await db.shift.findFirst({
      where: { id: s.id },
      include: {
        event: { select: { id: true, title: true, slug: true, organizationId: true, organization: { select: { slug: true } } } },
        registrations: { where: { status: { in: [...NOTIFIED_COMMITTED_STATUSES] } }, include: { volunteer: true } },
      },
    })
    if (!shift) continue
    notified += (await cancelShift(shift, actor)).notified
  }

  return NextResponse.json({
    removed: done.remove,
    cancelled: [...done.cancelQuiet, ...done.withPeople.map((s) => s.id)],
    ruleDeleted: ruleEnds,
    notified,
  })
}

const RULE_CHANGED_ERROR = "Des inscriptions sont arrivées sur cette permanence entre-temps : rechargez la page et recommencez."

/** The rule's dates got people since the organiser's confirmation (#1787): nothing is changed. */
class RuleChangedError extends Error {}

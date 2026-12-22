// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { absenceRanges } from "@/lib/volunteer-absence-db"
import { dayInAbsences } from "@/lib/volunteer-absence"
import { prisma } from "@/lib/prisma"
import { generateToken } from "@/lib/utils"
import { registrationToken } from "@/lib/token-vault"
import { LIVE_STATUSES, ShiftFullError, isSignupContention } from "@/lib/registration-capacity"
import { RoleLimitError } from "@/lib/role-limit"
import { minimumAgeRefusal } from "@/lib/signup-eligibility"
import { memberMayTake, reservedRoles } from "@/lib/role-reservation"
import { answerConditionProblems, reservedAnswerConditions } from "@/lib/role-answer"
import { openHorizonDay, registrationState } from "@/lib/registration-window"
import { orgTimeZone } from "@/lib/time-zone"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { clearShiftDeclines } from "@/lib/shift-decline-clear"
import { logEvent, SYSTEM_ACTOR } from "@/lib/event-log"
import { reportError } from "@/lib/report-error"
import {
  AssignedOnlyError, DuplicateError, OverlapError, SignupRefusalError, SignupWorkloadError,
  judgeSignupWorkload, lockSignupShifts, planSignupPlacements, type SignupTx,
} from "@/lib/signup-transaction"
import { toMin, toMinEnd } from "@/lib/gantt-utils"
import { dayKey, outcomeOfStatus, seriesCandidates, type SeriesDateOutcome, type SeriesRefusalReason } from "@/lib/registration-series"

/**
 * Production of a series' dates (#1921): one ordinary registration per date, through the same
 * checks under lock as the public sign-up (src/lib/signup-transaction.ts). One transaction per date,
 * so a date that cannot be taken (full, overlap, a rule of the poste) is refused on its own and
 * written as such, instead of refusing the whole series as a public selection would.
 *
 * The consent and the proof of the address were given once, when the series was created: a series
 * is « active » only then. Each date gets a fresh registration token like any registration, never
 * emailed by this function: the person's personal link opens all their registrations of the event.
 *
 * Locks, in the order every sign-up takes them: workload, shift, volunteer, then the series row,
 * which serialises two passes over the same series and the stop of the series (status read again
 * under it). A day is produced once: a line in RegistrationSeriesDate, unique per series and day.
 */

/** Bounds the work of one date's transaction, as the public sign-up does (#1838). */
const SERIES_DATE_TRANSACTION = { timeout: 15_000 } as const

export type SeriesDateResult = {
  day: string
  shiftId: string
  outcome: SeriesDateOutcome
  reason?: SeriesRefusalReason
  registrationId?: string
}

export type MaterializeResult = {
  /** Dates written by this pass, in date order. */
  dates: SeriesDateResult[]
  /** Why the pass stopped before its end, if it did. */
  stopped?: "not_active" | "closed" | "busy" | "member_gone"
}

/** A refusal of one date, from the checks under lock; null for anything else (rethrown). */
function refusalReason(e: unknown): SeriesRefusalReason | null {
  if (e instanceof ShiftFullError) return "full"
  if (e instanceof OverlapError) return "overlap"
  if (e instanceof RoleLimitError) return "role_limit"
  if (e instanceof SignupWorkloadError) return "workload"
  if (e instanceof AssignedOnlyError) return "assigned_only"
  return null
}

/** Thrown inside a date's transaction to end the pass; nothing of that date is written. */
class StopPass extends Error {
  constructor(readonly reason: NonNullable<MaterializeResult["stopped"]>) {
    super(`Series pass stopped: ${reason}`)
  }
}

/**
 * Produces the dates a series still has to produce. Idempotent: run it again, or twice at once, and
 * each day is produced once. Returns what this pass wrote; telling the person is the caller's job
 * (RegistrationSeriesDate.notifiedAt), so one recap covers a whole pass.
 */
export async function materializeSeries(seriesId: string, opts: { now?: Date; silent?: boolean } = {}): Promise<MaterializeResult> {
  const now = opts.now ?? new Date()
  // The creation pass is told on the page: its dates are logged as already notified, in the same
  // commit as each date, so a crash in between never turns them into a recap email (#1921).
  const notifiedAt = opts.silent ? now : null
  const series = await prisma.registrationSeries.findUnique({
    where: { id: seriesId },
    select: {
      id: true, eventId: true, volunteerId: true, recurrenceId: true, startTime: true, fromDay: true, untilDay: true,
      status: true, source: true, charterAcceptedHash: true, charterAcceptedAt: true,
      event: {
        select: {
          id: true, organizationId: true, publicStatus: true, registrationsOpen: true, registrationOpensAt: true,
          registrationClosesAt: true, overlapsAllowed: true, openWeeksAhead: true, organization: { select: { timeZone: true } },
        },
      },
      recurrence: { select: { id: true, eventId: true, startTime: true, endTime: true, slotMinutes: true } },
      dates: { select: { day: true } },
    },
  })
  if (!series || series.status !== "active" || !series.recurrence) return { dates: [], stopped: "not_active" }
  const { event } = series
  // Same event for the rule and the series: the foreign keys alone don't say it.
  if (series.recurrence.eventId !== series.eventId) return { dates: [], stopped: "not_active" }
  if (!registrationState(event, now).open) return { dates: [], stopped: "closed" }
  const timeZone = orgTimeZone(event.organization)

  const rule = series.recurrence
  const singleSlot = toMinEnd(rule.endTime, rule.startTime) - toMin(rule.startTime) <= rule.slotMinutes
  const shifts = await prisma.shift.findMany({
    // A rule with one shift a day: its day is the date, whatever the hours (a change of hours from
    // a date leaves the earlier dates at the old start). Several slots a day: the series' slot.
    where: { eventId: series.eventId, recurrenceId: series.recurrenceId, ...(singleSlot ? {} : { startTime: series.startTime }), status: "open" },
    select: { id: true, date: true, startTime: true, endTime: true, status: true, label: true, roleName: true, minAge: true },
  })
  // The rolling window (#1922): dates beyond it are left unlogged, produced by a later pass once
  // they open; the lock step refuses them anyway if the window shrank since this read.
  const horizon = openHorizonDay(now, event.openWeeksAhead, timeZone)
  const candidates = seriesCandidates({
    shifts,
    startTime: singleSlot ? null : series.startTime,
    fromDay: series.fromDay,
    untilDay: series.untilDay,
    loggedDays: series.dates.map((d) => dayKey(d.day)),
    startsAt: (s) => shiftStartsAt(s, timeZone),
    now,
  }).filter((s) => horizon === null || dayKey(s.date) <= horizon)
  // Days of a declared absence (#1923) are not even tried; produceDate checks again under the lock.
  const away = await absenceRanges(prisma, series.volunteerId, series.fromDay)
  const toProduce = away.length > 0 ? candidates.filter((s) => !dayInAbsences(dayKey(s.date), away)) : candidates

  const dates: SeriesDateResult[] = []
  for (const shift of toProduce) {
    try {
      const result = await prisma.$transaction((tx) => produceDate(tx, { series, event, shift, timeZone, notifiedAt }), SERIES_DATE_TRANSACTION)
      if (result) dates.push(result)
    } catch (e) {
      if (e instanceof StopPass) {
        // The member was erased or is no longer this organisation's: the series ends for good.
        if (e.reason === "member_gone") {
          await prisma.registrationSeries.updateMany({ where: { id: series.id, status: "active" }, data: { status: "stopped", stoppedAt: now } })
        }
        return { dates, stopped: e.reason }
      }
      // Locks not granted soon: the next pass takes this date again.
      if (isSignupContention(e)) return { dates, stopped: "busy" }
      throw e
    }
  }
  for (const d of dates) {
    if (!d.registrationId || d.outcome === "refused") continue
    await logEvent({
      eventId: series.eventId,
      actor: SYSTEM_ACTOR,
      action: d.outcome === "waiting" ? "registration.waitlist_joined" : d.outcome === "requested" ? "registration.requested" : "registration.created",
      entityType: "Registration",
      entityId: d.registrationId,
      changes: { shiftId: { from: null, to: d.shiftId }, source: { from: null, to: series.source }, series: { from: null, to: series.id } },
    }).catch(reportError("registration_series.log"))
  }
  return { dates }
}

type SeriesRow = {
  id: string
  eventId: string
  volunteerId: string
  source: string
  charterAcceptedHash: string | null
  charterAcceptedAt: Date | null
}

async function produceDate(tx: SignupTx, input: {
  series: SeriesRow
  event: { id: string; organizationId: string; overlapsAllowed: boolean }
  shift: { id: string; date: Date; startTime: string; endTime: string; label: string; roleName: string; minAge: number | null }
  timeZone: string
  notifiedAt: Date | null
}): Promise<SeriesDateResult | null> {
  const { series, event, shift, timeZone } = input
  const eventId = series.eventId
  const day = dayKey(shift.date)
  let current
  let workloadGate
  try {
    ({ current, workloadGate } = await lockSignupShifts(tx, { eventId, shifts: [shift], lockIds: [shift.id], shiftShareLink: null, timeZone }))
  } catch (e) {
    // Closed, cancelled or started meanwhile: no line, nothing to produce for this day now.
    if (e instanceof AssignedOnlyError || e instanceof SignupRefusalError) return null
    throw e
  }

  // The shift as it is now, under its lock (AUTHZ-05): poste, minimum age and date read again.
  const locked = current[0]

  // The member, locked (#285) and still this organisation's, not erased. A record merged into
  // another one meanwhile (#600) hands its series over: the merge moved it, the next pass follows.
  const [member] = await tx.$queryRaw<{ id: string; organizationId: string | null; erasedAt: Date | null; mergedIntoId: string | null; active: boolean; tags: string[]; birthDate: Date | null }[]>`
    SELECT id, "organizationId", "erasedAt", "mergedIntoId", active, tags, "birthDate" FROM "Volunteer" WHERE id = ${series.volunteerId} FOR UPDATE`
  if (member?.mergedIntoId) throw new StopPass("busy")
  if (!member || member.erasedAt || member.organizationId !== event.organizationId) throw new StopPass("member_gone")

  // The series, locked last (a merge locks the records, then moves the series: same order): its
  // status and owner read under the lock decide, and a day already logged by a concurrent pass is
  // seen here.
  const [row] = await tx.$queryRaw<{ status: string; volunteerId: string; fromDay: Date; untilDay: Date | null }[]>`SELECT status, "volunteerId", "fromDay", "untilDay" FROM "RegistrationSeries" WHERE id = ${series.id} FOR UPDATE`
  if (row?.status !== "active") throw new StopPass("not_active")
  if (row.volunteerId !== member.id) throw new StopPass("busy")
  // The period again, under the lock: a permanence stopped since the candidates were read moved
  // the series' end before this date (src/lib/registration-series-rule.ts); nothing is written.
  if (day < dayKey(row.fromDay) || (row.untilDay && day > dayKey(row.untilDay))) return null
  const logged = await tx.registrationSeriesDate.findUnique({ where: { seriesId_day: { seriesId: series.id, day: shift.date } }, select: { id: true } })
  if (logged) return null

  const write = async (result: Omit<SeriesDateResult, "day" | "shiftId">): Promise<SeriesDateResult> => {
    await tx.registrationSeriesDate.create({
      data: { seriesId: series.id, day: shift.date, outcome: result.outcome, reason: result.reason ?? null, registrationId: result.registrationId ?? null, notifiedAt: input.notifiedAt },
    })
    return { day, shiftId: shift.id, ...result }
  }

  // Already on this shift (taken on its own before): the series links it, no second registration.
  const held = await tx.registration.findFirst({
    where: { shiftId: shift.id, volunteerId: member.id, status: { in: [...LIVE_STATUSES, "unconfirmed"] } },
    select: { id: true, status: true, seriesId: true },
  })
  if (held) {
    if (!held.seriesId) await tx.registration.update({ where: { id: held.id }, data: { seriesId: series.id } })
    return write({ outcome: outcomeOfStatus(held.status), registrationId: held.id })
  }

  // A declared absence (#1923), read under the member's lock that its declaration takes too: the
  // day is skipped, not logged, so it is produced again if the absence is shortened or ended.
  if (dayInAbsences(day, await absenceRanges(tx, member.id, shift.date))) return null

  // The rules of the poste as they are now, for this member: a tag removed or an answer changed
  // since the series was created refuses the date (#470, #962).
  const roleShifts = await tx.shift.findMany({
    where: { eventId, roleName: locked.roleName, status: { not: "cancelled" } },
    select: { roleName: true, reservedTags: true, reservedQuestionId: true, reservedAnswers: true },
  })
  const reserved = reservedRoles(roleShifts).get(locked.roleName)
  if (reserved && !(member.active && memberMayTake(member.tags, reserved))) return write({ outcome: "refused", reason: "reserved" })
  const conditions = reservedAnswerConditions(roleShifts)
  if (conditions.size > 0) {
    const stored = await tx.questionAnswer.findMany({ where: { eventId, volunteerId: member.id }, select: { questionId: true, values: true } })
    const answers = new Map(stored.filter((a) => a.values.length > 0).map((a) => [a.questionId, a.values]))
    if (answerConditionProblems([locked], conditions, answers).length > 0) return write({ outcome: "refused", reason: "reserved" })
  }
  if (minimumAgeRefusal([locked], member.birthDate ? dayKey(member.birthDate) : undefined)) return write({ outcome: "refused", reason: "minimum_age" })

  let planned
  try {
    planned = await planSignupPlacements(tx, {
      eventId, volunteerId: member.id, shiftIds: [shift.id], current, proven: true, notPending: {},
      hiddenRoles: new Set(), overlapsAllowed: event.overlapsAllowed, viaShiftShareLink: false,
    })
    await judgeSignupWorkload(tx, {
      eventId, volunteerId: member.id, workloadGate, placements: planned.placements, liveNow: planned.liveNow,
      proven: true, createdNow: false, birthDateValue: member.birthDate ?? undefined,
    })
  } catch (e) {
    // Seen above under the same locks; kept for safety, as a link would be.
    if (e instanceof DuplicateError) return null
    const reason = refusalReason(e)
    if (!reason) throw e
    return write({ outcome: "refused", reason })
  }

  const [{ placement: planned0 }] = planned.placements
  // A series the organiser started (#1921) never waits for their own approval (#484), as a
  // registration they add by hand: a free spot is a place. Places are counted the same either way.
  const placement = planned0.status === "requested" && series.source === "admin_manual" ? { status: "active" as const } : planned0
  const created = await tx.registration.create({
    data: {
      eventId,
      shiftId: shift.id,
      volunteerId: member.id,
      source: series.source,
      ...registrationToken.data(generateToken()),
      status: placement.status,
      waitingPosition: placement.status === "waiting" ? placement.waitingPosition : null,
      charterAcceptedHash: series.charterAcceptedHash,
      charterAcceptedAt: series.charterAcceptedAt,
      seriesId: series.id,
      linkEmailedAt: null,
    },
    select: { id: true, status: true },
  })
  // Taking a shift removes a « Je ne peux pas » answer for it (#1303), in the same commit.
  await clearShiftDeclines(tx, member.id, [shift.id])
  return write({ outcome: outcomeOfStatus(created.status), registrationId: created.id })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { serverTexts } from "@/i18n/answers"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { shiftDay, shiftHours, shiftName, type FinderTexts, type PoolMember } from "@/lib/open-shifts"
import type { loadOpenShiftsContext } from "@/lib/open-shifts-data"
import type { OrgScopedPrisma } from "@/lib/prisma-org"
import { askedQuestions } from "@/lib/question-scope"
import { BOOKED_STATUSES, COMMITTED_STATUSES } from "@/lib/registration-capacity"
import { hasWaitlist, replacementAudience, type LeftOutReason, type ReplacementAudience, type ReplacementShiftView } from "@/lib/replacement-send"
import { storedAnswersComplete } from "@/lib/replacement-take-server"
import { roleLimitBreaches, roleLimits } from "@/lib/role-limit"
import { orgTimeZone } from "@/lib/time-zone"
import { WORKLOAD_EVENT_SELECT, judgeDutyChange, workloadGateOf } from "@/lib/workload-guard"
import { parsePersonalLimits } from "@/lib/workload-personal"
import type { DutyShift } from "@/lib/workload-policy"

const say = serverTexts("messageAnswers")

/** How the sent messages and the event's log name a call. */
export const REPLACEMENT_CALL_SUBJECT = () => say("replacementSubject")

type Context = NonNullable<Awaited<ReturnType<typeof loadOpenShiftsContext>>>

/**
 * Who a replacement call (#1927) would go to, for the shifts it can go out for: the page and the
 * send alike. Every rule takeReplacementPlace applies to the person is asked here first, with the
 * same functions, so nobody is written to for a place they would then be refused. The rolling
 * window is not asked: a call is the organiser's own request.
 */
export async function loadReplacementAudiences(db: OrgScopedPrisma, ctx: Context, onlyShiftId?: string) {
  const { event } = ctx
  const now = new Date()
  const timeZone = orgTimeZone(event.organization)
  const shifts = ctx.replacementShifts.filter((s) => (!onlyShiftId || s.id === onlyShiftId) && shiftStartsAt({ date: new Date(`${s.date}T00:00:00Z`), startTime: s.startTime }, timeZone) > now)
  const pool = ctx.replacementPool
  if (shifts.length === 0 || pool.length === 0) return shifts.map((shift) => ({ shift, waitlist: hasWaitlist(ctx.registrations, shift.id), audience: { recipients: [], leftOut: [] } as ReplacementAudience }))

  const [settings, rows, registrations, answers, phones, limits] = await Promise.all([
    db.event.findFirstOrThrow({ where: { id: event.id }, select: { ...WORKLOAD_EVENT_SELECT, requirePhone: true, questions: { where: { archivedAt: null }, orderBy: { position: "asc" } } } }),
    db.shift.findMany({ where: { eventId: event.id }, select: { id: true, roleName: true, date: true, startTime: true, endTime: true, status: true, maxPerVolunteer: true, mealOnTheGo: true, placeId: true } }),
    db.registration.findMany({ where: { eventId: event.id, volunteerId: { in: pool }, status: { in: [...BOOKED_STATUSES] } }, select: { volunteerId: true, shiftId: true, status: true, phone: true } }),
    db.questionAnswer.findMany({ where: { eventId: event.id, volunteerId: { in: pool } }, select: { volunteerId: true, questionId: true, values: true } }),
    db.volunteer.findMany({ where: { id: { in: pool } }, select: { id: true, phone: true } }),
    db.eventVolunteerLimit.findMany({ where: { eventId: event.id, volunteerId: { in: pool } }, select: { volunteerId: true, values: true } }),
  ])
  const gate = workloadGateOf(settings)
  const roleMax = roleLimits(rows)
  const shiftOf = new Map(rows.map((s) => [s.id, s]))
  const duty = (id: string): DutyShift[] => {
    const s = shiftOf.get(id)
    return s && s.status !== "cancelled" ? [{ id: s.id, date: s.date, startTime: s.startTime, endTime: s.endTime, mealOnTheGo: s.mealOnTheGo, placeId: s.placeId }] : []
  }
  const committed: readonly string[] = COMMITTED_STATUSES
  const factsOf = new Map(pool.map((id) => {
    const regs = registrations.filter((r) => r.volunteerId === id)
    return [id, {
      regs,
      before: regs.filter((r) => committed.includes(r.status)).flatMap((r) => duty(r.shiftId)),
      phone: !!phones.find((p) => p.id === id)?.phone?.trim() || regs.some((r) => r.status !== "unconfirmed" && r.phone?.trim()),
      answers: new Map(answers.filter((a) => a.volunteerId === id).map((a) => [a.questionId, a.values])),
      personal: parsePersonalLimits(limits.find((l) => l.volunteerId === id)?.values),
    }] as const
  }))

  return shifts.map((shift) => {
    const asked = askedQuestions(settings.questions, [shift.roleName])
    const obstacle = (member: PoolMember): LeftOutReason | null => {
      const facts = factsOf.get(member.id)!
      if (settings.requirePhone && !facts.phone) return "incomplete"
      if (asked.length > 0 && !storedAnswersComplete(asked, facts.answers)) return "incomplete"
      if (roleLimitBreaches([shift], facts.regs.flatMap((r) => shiftOf.get(r.shiftId) ?? []), roleMax).length > 0) return "role_limit"
      const person = { birthDate: member.birthDate ? new Date(`${member.birthDate}T00:00:00Z`) : null, personal: facts.personal }
      return judgeDutyChange(gate, facts.before, { add: duty(shift.id) }, person).ok ? null : "workload"
    }
    return {
      shift,
      waitlist: hasWaitlist(ctx.registrations, shift.id),
      audience: replacementAudience({ ...ctx, registrations, shift, pool, eventOverlapsAllowed: event.overlapsAllowed, obstacle }),
    }
  })
}

const nameOf = (m: PoolMember) => `${m.firstName} ${m.lastName}`.trim()

/** The same, as the screen needs it: names and reasons, nothing else about the people. */
export async function replacementShiftViews(t: FinderTexts, db: OrgScopedPrisma, ctx: Context): Promise<ReplacementShiftView[]> {
  return (await loadReplacementAudiences(db, ctx)).map(({ shift, waitlist, audience }) => ({
    id: shift.id,
    label: shiftName(shift),
    day: shiftDay(shift.date),
    shortDay: shiftDay(shift.date, "short"),
    hours: shiftHours(t, shift),
    placesLeft: shift.placesLeft,
    requiresApproval: !!shift.requiresApproval,
    waitlist,
    lastCall: ctx.lastCalls[shift.id] ?? null,
    recipients: audience.recipients.map((m) => ({ id: m.id, name: nameOf(m) })),
    leftOut: audience.leftOut.map(({ member, reason }) => ({ id: member.id, name: nameOf(member), reason })),
  }))
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { SignupTx } from "@/lib/signup-transaction"
import { minimumAgeRefusal } from "@/lib/signup-eligibility"
import { memberMayTake, reservedRoles } from "@/lib/role-reservation"
import { answerConditionProblems, reservedAnswerConditions } from "@/lib/role-answer"
import { dayKey } from "@/lib/registration-series"

/**
 * The rules of a poste for a known member, read again in the transaction that gives them a place:
 * reserved tags (#470), answer condition (#962) and minimum age (#192), as they are now. Shared by
 * the dates of a series (#1921) and the replacement calls (#1927). Null when nothing stands in the way.
 */
export async function memberPosteRefusal(tx: SignupTx, input: {
  eventId: string
  /** The shift as read under its lock. */
  shift: { id: string; date: Date; label: string; roleName: string; minAge: number | null }
  member: { id: string; active: boolean; tags: string[]; birthDate: Date | null }
}): Promise<"reserved" | "minimum_age" | null> {
  const { eventId, shift, member } = input
  const roleShifts = await tx.shift.findMany({
    where: { eventId, roleName: shift.roleName, status: { not: "cancelled" } },
    select: { roleName: true, reservedTags: true, reservedQuestionId: true, reservedAnswers: true },
  })
  const reserved = reservedRoles(roleShifts).get(shift.roleName)
  if (reserved && !(member.active && memberMayTake(member.tags, reserved))) return "reserved"
  const conditions = reservedAnswerConditions(roleShifts)
  if (conditions.size > 0) {
    const stored = await tx.questionAnswer.findMany({ where: { eventId, volunteerId: member.id }, select: { questionId: true, values: true } })
    const answers = new Map(stored.filter((a) => a.values.length > 0).map((a) => [a.questionId, a.values]))
    if (answerConditionProblems([shift], conditions, answers).length > 0) return "reserved"
  }
  return minimumAgeRefusal([shift], member.birthDate ? dayKey(member.birthDate) : undefined) ? "minimum_age" : null
}

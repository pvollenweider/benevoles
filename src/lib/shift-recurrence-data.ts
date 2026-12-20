// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { getOrgClient } from "@/lib/prisma-org"
import { COMMITTED_STATUSES } from "@/lib/registration-capacity"
import type { RuleShift } from "@/lib/shift-recurrence"

/**
 * A recurring permanence (#866) and its shifts, through the organisation's scoped client: null
 * when the rule belongs to another organisation (or doesn't exist). Server only.
 */
export async function loadRuleShifts(db: ReturnType<typeof getOrgClient>, ruleId: string) {
  const rule = await db.shiftRecurrence.findFirst({
    where: { id: ruleId },
    include: { event: { select: { id: true, title: true, slug: true, organizationId: true, publicStatus: true, organization: { select: { slug: true } } } } },
  })
  if (!rule) return null
  const rows = await db.shift.findMany({ where: { recurrenceId: ruleId }, select: RULE_SHIFT_SELECT, orderBy: RULE_SHIFT_ORDER })
  return { rule, shifts: toRuleShifts(rows) }
}

/** What the change and stop plans read of a rule's shifts; read again under their lock by the stop. */
export const RULE_SHIFT_SELECT = {
  id: true, date: true, startTime: true, status: true, minVolunteers: true,
  registrations: { select: { status: true } },
  draftAssignments: { where: { status: "draft" }, select: { id: true } },
} as const
export const RULE_SHIFT_ORDER = [{ date: "asc" as const }, { startTime: "asc" as const }]

type RuleShiftRow = {
  id: string; date: Date; startTime: string; status: string; minVolunteers: number | null
  registrations: { status: string }[]; draftAssignments: { id: string }[]
}

/**
 * A rule's shift rows as the plans see them. A pending assignment draft (#1146) is history too
 * (#1787): a date that has one is cancelled, never deleted with it.
 */
export function toRuleShifts(rows: RuleShiftRow[]): RuleShift[] {
  const committed = new Set<string>(COMMITTED_STATUSES)
  return rows.map((s) => ({
    id: s.id,
    date: s.date.toISOString().slice(0, 10),
    startTime: s.startTime,
    status: s.status,
    committed: s.registrations.filter((r) => committed.has(r.status)).length,
    hasHistory: s.registrations.length > 0 || s.draftAssignments.length > 0,
    minVolunteers: s.minVolunteers,
  }))
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Reminders fitted to regular activities (#1933). A person who comes every Thursday knows when she
 * works: three emails a week would teach her to ignore every email of the platform, the ones that
 * matter included. So a day whose registrations all belong to series gets no per-date reminder by
 * default; the person can ask for one the day before. A one-off registration the same day keeps the
 * usual reminders for the whole day, and messages about a change (a cancelled or moved shift, a
 * closure) never pass through here.
 *
 * Pure: no Prisma, no clock. Read by both reminder paths: the legacy windows of the hourly cron
 * (`reminderJ2Sent`, `reminderJ1Sent`, `reminderDdSent`) and the event's own rules (claim, delivery
 * and preview). Plan: docs/plan-activites-regulieres.md, section 5.
 */

import type { ReminderKey } from "./notification-settings"
import { eventUsesCustomReminderRules, reminderRuleHours } from "./reminder-rules"
import { SERIES_REMINDER_MODES } from "./statuses"

/** « none »: no reminder per date; « eve »: the one of the day before; « monthly »: a digest around the 25th. */
export type SeriesReminderMode = (typeof SERIES_REMINDER_MODES)[number]

const MODES: readonly SeriesReminderMode[] = SERIES_REMINDER_MODES

/** The modes a person or an organiser can choose. */
export const SERIES_REMINDER_CHOICES = ["none", "eve", "monthly"] as const
export type SeriesReminderChoice = (typeof SERIES_REMINDER_CHOICES)[number]

/** An event's default when nothing was chosen: quiet. */
export const SERIES_REMINDER_DEFAULT: SeriesReminderMode = "none"

export function parseSeriesReminderMode(value: string | null | undefined): SeriesReminderMode | null {
  return MODES.includes(value as SeriesReminderMode) ? (value as SeriesReminderMode) : null
}

/** The person's own choice, else the event's default, else quiet. */
export function effectiveSeriesReminderMode(own: string | null | undefined, eventDefault: string | null | undefined): SeriesReminderMode {
  return parseSeriesReminderMode(own) ?? parseSeriesReminderMode(eventDefault) ?? SERIES_REMINDER_DEFAULT
}

/** What a day gets: every usual reminder, only the one of the day before, or none. */
export type DayReminderPolicy = "all" | "eve" | "none"

/** A registration as the policy reads it: the series it belongs to, if any, and that series' choice. */
export type SeriesLinkedRegistration = { series?: { reminderMode: string | null } | null }

/**
 * The reminders due for one person's day (#1933). Any registration outside a series keeps the usual
 * reminders for the whole day: the day is not « all series ». Otherwise one series asking for the
 * reminder of the day before is enough to send it (the email lists the whole day); a monthly digest
 * replaces the per-date reminders like « none ».
 */
export function dayReminderPolicy(registrations: readonly SeriesLinkedRegistration[], eventDefault: string | null | undefined): DayReminderPolicy {
  if (registrations.length === 0 || registrations.some((r) => !r.series)) return "all"
  const modes = registrations.map((r) => effectiveSeriesReminderMode(r.series!.reminderMode, eventDefault))
  return modes.includes("eve") ? "eve" : "none"
}

/** Whether a legacy window (J-2, J-1, day of) still goes out for a day under this policy. */
export function legacyReminderKept(policy: DayReminderPolicy, key: ReminderKey): boolean {
  if (policy === "all") return true
  return policy === "eve" && key === "j1"
}

type RuleHours = { id: string; hours: number | null }

/** The delays that read as « the day before »: from the morning before to the evening before. */
export const EVE_RULE_HOURS = { min: 12, max: 36 } as const

/**
 * The event rule that stands for « the day before »: the active rule closest to 24 hours before the
 * first shift, between 12 and 36 hours, the earlier one on a tie (26 h rather than 22 h: the evening
 * before, not the morning of). Null when no rule falls in that range: an event whose only delay is
 * 2 h sends nothing to a person who asked for the day before, rather than a reminder she did not
 * choose (decision 2026-12-22).
 */
export function eveRuleId(rules: readonly RuleHours[]): string | null {
  return closestTo24(rules.filter((r) => r.hours !== null && r.hours >= EVE_RULE_HOURS.min && r.hours <= EVE_RULE_HOURS.max))
}

function closestTo24(rules: readonly RuleHours[]): string | null {
  let best: { id: string; gap: number; hours: number } | null = null
  for (const rule of rules) {
    if (rule.hours === null) continue
    const gap = Math.abs(rule.hours - 24)
    if (!best || gap < best.gap || (gap === best.gap && rule.hours > best.hours)) best = { id: rule.id, gap, hours: rule.hours }
  }
  return best?.id ?? null
}

/** Whether one of the event's own rules still goes out for a day under this policy. */
export function customRuleKept(policy: DayReminderPolicy, ruleId: string, activeRules: readonly RuleHours[]): boolean {
  if (policy === "all") return true
  return policy === "eve" && eveRuleId(activeRules) === ruleId
}

type RuleLike = { id: string; unit: string; value: number; enabled?: boolean; archivedAt?: Date | null }

/**
 * The filter both custom-rule paths apply (#1933): the cron before it claims an occurrence, the
 * preview before it announces one, the claim and the delivery once more on the rows they re-read.
 * `rules` is every rule of the event; only the active ones can stand for the eve.
 */
export function seriesRuleFilter(eventDefault: string | null | undefined, rules: readonly RuleLike[]) {
  const active = activeRuleHours(rules)
  return (group: { registrations: readonly SeriesLinkedRegistration[] }, rule: { id: string }): boolean =>
    customRuleKept(dayReminderPolicy(group.registrations, eventDefault), rule.id, active)
}

function activeRuleHours(rules: readonly RuleLike[]): RuleHours[] {
  return rules.filter((r) => !r.archivedAt && r.enabled !== false).map((r) => ({ id: r.id, hours: reminderRuleHours(r) }))
}

/**
 * Whether « la veille » would send nothing for this event: its own rules have no active one from
 * 12 to 36 hours before, or, without rules of its own, the organisation turned the J-1 reminder
 * off. Where the person chooses it, the page and the emails then say so instead of promising an
 * email (#1933). The event switch (`remindersEnabled`) is told apart by the callers.
 */
export function eveReminderUnavailable(rules: readonly RuleLike[], organisationJ1: boolean): boolean {
  return eveReminderGap(rules, organisationJ1) !== null
}

/** Why « la veille » sends nothing, so the organiser is told what to change; null when it goes out. */
export function eveReminderGap(rules: readonly RuleLike[], organisationJ1: boolean): "rules" | "organisation" | null {
  if (!eventUsesCustomReminderRules(rules)) return organisationJ1 ? null : "organisation"
  return eveRuleId(activeRuleHours(rules)) === null ? "rules" : null
}

/** Why an occurrence is dropped, in the admin's email history. */
export const SERIES_QUIET_REASON = "Date d'une série : pas de rappel demandé."

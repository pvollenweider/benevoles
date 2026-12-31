// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchReminders } from "./reminders-answer"
import type { ReminderRuleInput } from "./reminder-rules"

/** A compact before/after description for the event log, disabled rules included; French until the log has a language (#1981). */
export function reminderRulesDescription(rules: readonly Pick<ReminderRuleInput, "unit" | "value" | "enabled">[]): string {
  if (rules.length === 0) return frenchReminders("rules.logged.none")
  return rules.map((rule) => {
    const delay = frenchReminders(rule.unit === "days" ? "delay.days" : "delay.hours", { count: rule.value })
    return rule.enabled ? delay : frenchReminders("rules.logged.off", { delay })
  }).join(", ")
}

export type ReminderRulesSnapshot = {
  mode: "default" | "custom"
  rules: readonly Pick<ReminderRuleInput, "unit" | "value" | "enabled">[]
}

/**
 * The change the event log records (#1139): the mode and the compact list before/after, nothing
 * that is not needed to understand what the organiser changed.
 */
export function reminderRulesChange(
  before: ReminderRulesSnapshot,
  after: ReminderRulesSnapshot,
): Record<string, { from: unknown; to: unknown }> {
  const changes: Record<string, { from: unknown; to: unknown }> = {}
  if (before.mode !== after.mode) {
    changes.reminderRulesMode = { from: before.mode, to: after.mode }
  }
  const from = reminderRulesDescription(before.rules)
  const to = reminderRulesDescription(after.rules)
  if (from !== to) changes.reminderRules = { from, to }
  return changes
}

/** A registration that can be grouped and whose confirmation time decides late sign-ups. */

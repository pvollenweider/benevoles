// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Sentences of an event's overview page (the « Aperçu » tab): the places in words instead of four
 * stat cards, the last message sent and the next automatic reminder. Pure: no Prisma, no clock.
 */

import { currentLocale } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { shiftInstants } from "./ics"
import { localDay } from "./day-of"
import { REMINDER_WINDOW_HOURS, type RemindersState } from "./automatic-reminders"
import type { ReminderKey } from "./notification-settings"
import {
  type CustomReminderPreviewView,
  type EventReminderRuleView,
} from "./reminder-rules"

/** « 30 personnes confirmées, 2 demandes à traiter, 16 places encore libres. » Null without a place. */
export function placesSentence(t: ReturnType<typeof useTranslations<"eventHome">>, p: { capacity: number; confirmed: number; requested: number; left: number; unconfirmed?: number }): string | null {
  if (p.capacity === 0) return null
  return t("places", { confirmed: p.confirmed, unconfirmed: p.unconfirmed ?? 0, requested: p.requested, left: p.left })
}

/** `key` is a `ReminderKey` for the legacy path, the rule's index for a custom one. */
export type NextReminder = { key: string; reminder: ReminderKey | Pick<EventReminderRuleView, "unit" | "value">; /** "YYYY-MM-DD" in the organisation's zone. */ day: string }

/**
 * The next automatic reminder the hourly cron will send, for the event's shifts still to come:
 * per calendar day, the first shift's start minus the reminder's window (REMINDER_WINDOW_HOURS),
 * the earliest one whose window has not closed yet. Only the reminders in `keys` (those on).
 * A day without anyone registered sends nothing: the sentence that uses this says « inscrits ».
 */
export function nextAutomaticReminder(
  shifts: { date: string; startTime: string; endTime: string }[],
  keys: ReminderKey[],
  now: Date,
  timeZone: string,
): NextReminder | null {
  const firstStart = new Map<string, number>()
  for (const s of shifts) {
    const start = shiftInstants(s, timeZone).start.getTime()
    const day = s.date.slice(0, 10)
    if (!firstStart.has(day) || start < firstStart.get(day)!) firstStart.set(day, start)
  }
  let best: { key: ReminderKey; at: number } | null = null
  for (const start of firstStart.values()) {
    for (const key of keys) {
      const { minHours, maxHours } = REMINDER_WINDOW_HOURS[key]
      const closes = start - minHours * 3_600_000
      if (closes <= now.getTime()) continue
      const at = Math.max(now.getTime(), start - ((minHours + maxHours) / 2) * 3_600_000)
      if (!best || at < best.at) best = { key, at }
    }
  }
  return best ? { key: best.key, reminder: best.key, day: localDay(new Date(best.at), timeZone) } : null
}

/**
 * The legacy next reminder of the overview (#705, #1139): both `on` and `partly-off` send the
 * reminders in `state.on`; only `partly-off` was lost when the page switched to `kind === "on"`.
 */
export function nextLegacyReminder(
  state: RemindersState,
  shifts: { date: string; startTime: string; endTime: string }[],
  now: Date,
  timeZone: string,
): NextReminder | null {
  return state.kind === "on" || state.kind === "partly-off"
    ? nextAutomaticReminder(shifts, state.on, now, timeZone)
    : null
}

/**
 * The overview line of an event with its own rules (#1139), read from the same preview the
 * message page shows (`loadEventReminderRulesState` + `nextEventReminderPreview`), never from a
 * second computation over the event's shifts: a volunteer registered only on the later shift of
 * the day can be due before the day's first shift is.
 */
export function nextCustomReminderFromPreview(
  preview: CustomReminderPreviewView,
  rules: readonly EventReminderRuleView[],
  timeZone: string,
): NextReminder | null {
  if (preview.state !== "scheduled" && preview.state !== "queued") return null
  const rule = rules.find((candidate) => candidate.id === preview.ruleId)
  if (!rule) return null
  return { key: `rule-${rule.id}`, reminder: { unit: rule.unit, value: rule.value }, day: localDay(new Date(preview.dueAt), timeZone) }
}

/** « Rappel J-2 », or « 7 jours avant » for one of the event's own delays. */
export function nextReminderLabel(t: ReturnType<typeof useTranslations<"eventHome">>, { reminder }: NextReminder): string {
  return typeof reminder === "string" ? t(`messages.kinds.${reminder}`) : t(reminder.unit === "days" ? "messages.before.days" : "messages.before.hours", { count: reminder.value })
}

/** « « Infos parking », le 3 octobre, à 25 personnes. » */
export function lastMessageSentence(t: ReturnType<typeof useTranslations<"eventHome">>, m: { subject: string; createdAt: Date; recipientCount: number }, timeZone: string): string {
  const day = dateText(m.createdAt, currentLocale(), { timeZone, day: "numeric", month: "long" })
  return t("messages.sent", { subject: m.subject, day, count: m.recipientCount })
}

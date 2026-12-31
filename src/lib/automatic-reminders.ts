// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * What automatic reminders will actually go out for one event (#705), shared by the pre-publish
 * review item (#565) and the reminders box of the admin event page. Pure: no Prisma, no clock.
 *
 * The windows are the cron's (`/api/cron/reminders`, hourly): a reminder leaves when the first
 * shift of the volunteer's day starts between `minHours` and `maxHours` from now, and is grouped
 * per volunteer, event and day (#672).
 */

import type { useTranslations } from "next-intl"
import { REMINDER_KEYS, type NotificationSettings, type ReminderKey } from "./notification-settings"
import { eventUsesCustomReminderRules, reminderRuleDelayBefore, type ReminderRuleInput } from "./reminder-rules"

type Texts = ReturnType<typeof useTranslations<"reminders">>

/** Send windows of the reminders cron, in hours before the first shift of the day. */
export const REMINDER_WINDOW_HOURS: Record<ReminderKey, { minHours: number; maxHours: number }> = {
  j2: { minHours: 47, maxHours: 49 },
  j1: { minHours: 23, maxHours: 25 },
  dd: { minHours: 2, maxHours: 4 },
}

/** « environ 48 h » for a narrow window around a round figure, « 2 à 4 h » otherwise. */
export function reminderTiming(t: Texts, key: ReminderKey): string {
  const { minHours, maxHours } = REMINDER_WINDOW_HOURS[key]
  return maxHours - minHours <= 2 && minHours >= 12
    ? t("auto.timing.about", { hours: String((minHours + maxHours) / 2) })
    : t("auto.timing.between", { min: String(minHours), max: String(maxHours) })
}

/** One of the event's own rules (#1139), as the summaries read it. */
export type CustomReminderRule = Pick<ReminderRuleInput, "unit" | "value" | "enabled">

export type RemindersFacts = {
  /** The event's « Rappels automatiques » checkbox. */
  eventEnabled: boolean
  /** The organization's email settings (#381). */
  organization: NotificationSettings["reminders"]
  /** Whether a shift of the event still starts in the future. */
  upcomingShifts: boolean
  /** The event's own rules (#1139). At least one row (even disabled) replaces the three switches. */
  customRules?: readonly CustomReminderRule[]
}

export type RemindersState =
  | { kind: "no-upcoming-shift" }
  | { kind: "event-off" }
  | { kind: "custom-off" }
  | { kind: "custom"; rules: CustomReminderRule[] }
  | { kind: "on" | "partly-off" | "org-off"; on: ReminderKey[]; off: ReminderKey[] }

/**
 * Which reminders will go out. An event with its own rules ignores the three organisation
 * switches entirely (#1139): event switch first, then all rules disabled, then upcoming shifts.
 * Without a rule row, the legacy order is unchanged: no shift, event switch, organisation.
 */
export function remindersState(r: RemindersFacts): RemindersState {
  const customRules = r.customRules ?? []
  if (eventUsesCustomReminderRules(customRules)) {
    if (!r.eventEnabled) return { kind: "event-off" }
    const enabled = customRules.filter((rule) => rule.enabled)
    if (enabled.length === 0) return { kind: "custom-off" }
    if (!r.upcomingShifts) return { kind: "no-upcoming-shift" }
    return { kind: "custom", rules: enabled }
  }
  if (!r.upcomingShifts) return { kind: "no-upcoming-shift" }
  if (!r.eventEnabled) return { kind: "event-off" }
  const on = REMINDER_KEYS.filter((k) => r.organization[k])
  const off = REMINDER_KEYS.filter((k) => !r.organization[k])
  return { kind: off.length === 0 ? "on" : on.length === 0 ? "org-off" : "partly-off", on, off }
}

export const EMAIL_SETTINGS_HREF = "/admin/settings/notifications"

export type RemindersSummary = {
  state: RemindersState["kind"]
  /** True when every reminder goes out. */
  ok: boolean
  title: string
  /** The reminders that go out, with their timing. A custom rule keys on its position. */
  sent: { key: string; label: string; timing: string }[]
  /** Plain sentences, in reading order. */
  notes: string[]
  links: { href: string; label: string }[]
}

const list = (t: Texts, keys: ReminderKey[]) => {
  const labels = keys.map((k) => t(`kinds.${k}`))
  return labels.length > 1 ? t("and", { first: labels.slice(0, -1).join(", "), last: labels[labels.length - 1] }) : labels[0]
}

/** The reminders box of the admin event page (#705): what will be sent, when, and where it is set. */
export function remindersSummary(t: Texts, r: RemindersFacts & { eventId: string; published: boolean }): RemindersSummary {
  const state = remindersState(r)
  const eventLink = { href: `/admin/events/${r.eventId}/edit#event-reminders`, label: t("auto.links.event") }
  const customLink = { href: `/admin/events/${r.eventId}/message#event-reminder-rules`, label: t("auto.links.rules") }
  const settingsLink = { href: EMAIL_SETTINGS_HREF, label: t("auto.links.settings") }
  const draftNote = t("auto.draft")
  const custom = eventUsesCustomReminderRules(r.customRules ?? [])

  switch (state.kind) {
    case "no-upcoming-shift":
      return {
        state: state.kind, ok: false, sent: [], links: [],
        title: t("auto.noShift.title"),
        notes: [t("auto.noShift.note")],
      }
    case "event-off":
      return {
        state: state.kind, ok: false, sent: [], links: [eventLink],
        title: t("auto.eventOff.title"),
        notes: [t(custom ? "auto.eventOff.rules" : "auto.eventOff.usual")],
      }
    case "custom-off":
      return {
        state: state.kind, ok: false, sent: [], links: [customLink],
        title: t("auto.rulesOff.title"),
        notes: [
          t("auto.rulesOff.note"),
          ...(!r.published ? [draftNote] : []),
        ],
      }
    case "custom": {
      const all = r.customRules ?? []
      const sent = state.rules.map((rule, index) => ({
        key: `rule-${index}`,
        label: t("auto.rules.item", { delay: reminderRuleDelayBefore(t, rule) }),
        // The delay already carries « avant »: no second timing sentence.
        timing: "",
      }))
      const off = all.filter((rule) => !rule.enabled).length
      const notes = [
        t("auto.rules.note"),
        t("auto.everyone"),
      ]
      if (off > 0) notes.push(t("auto.rules.off", { count: off }))
      if (!r.published) notes.push(draftNote)
      return {
        state: state.kind, ok: true, sent, notes, links: [customLink],
        title: t("auto.rules.title"),
      }
    }
    case "org-off":
      return {
        state: state.kind, ok: false, sent: [], links: [settingsLink, eventLink],
        title: t("auto.orgOff.title"),
        notes: [t("auto.orgOff.note")],
      }
    default: {
      const sent = state.on.map((key) => ({ key, label: t(`kinds.${key}`), timing: reminderTiming(t, key) }))
      const notes = [
        t("auto.everyone"),
      ]
      if (state.kind === "partly-off") {
        notes.push(t("auto.partlyOff.note", { count: state.off.length, kinds: list(t, state.off) }))
      }
      if (!r.published) notes.push(draftNote)
      return {
        state: state.kind, ok: state.kind === "on", sent, notes, links: [eventLink, settingsLink],
        title: t(state.kind === "on" ? "auto.on.title" : "auto.partlyOff.title"),
      }
    }
  }
}

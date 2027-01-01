// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { deadlineMoment, hasEarlierDeadline, selfCancelDeadline, type CancelDeadlineSetting, type MomentTexts, type SelfCancelReason, type ShiftWhen } from "./cancel-deadline"
import { frenchTimes } from "./spoken-time-answer"
import { teamNameOf } from "./team-name"

/**
 * The volunteer's own-cancellation rule (#946) in the emails and in the refusals of the server
 * (view `cancelDeadline`). The pages say theirs in withdraw-texts.ts.
 */
export type CancelDeadlineTexts = ReturnType<typeof useTranslations<"cancelDeadline">>

const count = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)

/** « 2 jours », « 4 heures », « 1 jour et 6 heures »; null without an earlier deadline. */
export function cancelDeadlineLabel(t: CancelDeadlineTexts, s: CancelDeadlineSetting | null | undefined): string | null {
  const days = count(s?.cancelDeadlineDays)
  const hours = count(s?.cancelDeadlineHours)
  if (days && hours) return t("daysAndHours", { days, hours })
  if (days) return t("days", { count: days })
  return hours ? t("hours", { count: hours }) : null
}

/** The rule in one sentence for the confirmation email; null when it is the default (until the start). */
export function cancelPolicySentence(t: CancelDeadlineTexts, s: CancelDeadlineSetting | null | undefined, organizationName?: string | null): string | null {
  const delay = cancelDeadlineLabel(t, s)
  return delay ? t("policy", { delay, team: teamNameOf(organizationName, frenchTimes("team")) }) : null
}

/** The refusal of the DELETE route (409), for a page loaded before the deadline or the start: the pages say the catalogue's text for the reason. */
export const cancelRefusedError = (t: CancelDeadlineTexts, reason: SelfCancelReason): string => t(`refused.${reason}`)

/**
 * The cancellation line of an automatic reminder, for the group's first shift; null without an
 * earlier deadline. Says the date while it is ahead, and who to tell once it has passed.
 */
export function reminderCancelNotice(t: CancelDeadlineTexts, tTime: MomentTexts, shift: ShiftWhen, setting: CancelDeadlineSetting | null | undefined, timeZone: string, now: Date, organizationName?: string | null): string | null {
  if (!hasEarlierDeadline(setting)) return null
  const team = teamNameOf(organizationName, frenchTimes("team"))
  const deadline = selfCancelDeadline(shift, setting, timeZone)
  return now.getTime() < deadline.getTime() ? t("until", { moment: deadlineMoment(tTime, deadline, timeZone), team }) : t("passed", { team })
}

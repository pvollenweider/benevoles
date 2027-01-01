// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import type { GroupFilter } from "./group-links"
import type { SignupShift } from "./public-signup"
import { formatDay, formatMoment, type RegistrationState } from "./registration-window"

/** Which sentence of messages/fr/public/event-page.json the event page says around its schedule (#648). */
export type EventPageTexts = ReturnType<typeof useTranslations<"eventPage">>

/** What the page says instead of the sign-up form; null when registrations are open. The API's refusal says the same (src/lib/signup-refusal-answer.ts). */
export function windowClosedText(state: RegistrationState, timeZone: string, t: EventPageTexts): string | null {
  if (state.open) return null
  switch (state.reason) {
    case "not_yet": return t("window.notYet", { moment: formatMoment(t, state.opensAt!, timeZone) })
    case "ended": return t("window.ended")
    case "closed": return t("window.closed")
    default: return t("window.notPublished")
  }
}

/** « jusqu'au samedi 30 juin à 23h59 », shown while open with a closing time. */
export function windowUntilText(state: RegistrationState, timeZone: string, t: EventPageTexts): string | null {
  return state.open && state.closesAt ? t("window.until", { moment: formatMoment(t, state.closesAt, timeZone) }) : null
}

/** The line when shifts are held back (#1922): how far ahead, and from which date. */
export function rollingWindowText(w: { weeks: number; hiddenFrom: string | null } | null | undefined, t: EventPageTexts): string | null {
  return w?.hiddenFrom ? t("window.rolling", { weeks: w.weeks, day: formatDay(w.hiddenFrom) }) : null
}

/** Said when a group link's filter can't apply (#947): a short notice, never an error page. */
export function groupNoticeText(filter: GroupFilter, t: EventPageTexts): string | null {
  if (filter.kind === "unknown") return t("group.unknown")
  if (filter.kind === "empty") return t("group.empty", { name: filter.name })
  return null
}

/** What the page says when no shift can be taken: over, or full (#866: a published event that is over). */
export function noShiftText(shifts: Pick<SignupShift, "status">[], ofTheseRoles: boolean, t: EventPageTexts): string {
  const ended = shifts.length > 0 && shifts.every((s) => s.status === "ended")
  if (ofTheseRoles) return t(ended ? "noShift.groupEnded" : "noShift.groupFull")
  return t(ended ? "noShift.ended" : "noShift.full")
}

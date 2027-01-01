// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { instantParts, shiftDayInSentence, shiftHours } from "@/i18n/format"
import type { SelfCancelReason } from "./cancel-deadline"

/**
 * Which sentence of messages/fr/personal/withdrawal.json a page says when a volunteer withdraws (#648):
 * shared by the event page, the event's personal page and the page of every registration.
 */
export type WithdrawTexts = ReturnType<typeof useTranslations<"withdrawal">>

/** The words depend on what the registration was: a place, a request, the waitlist or an offered place. */
export type WithdrawKind = "active" | "requested" | "waiting" | "offered"

export const withdrawKind = (status: string): WithdrawKind =>
  status === "requested" || status === "waiting" || status === "offered" ? status : "active"

/** « samedi 4 juillet » and « de 10h à 12h », « de 22h à 2h le lendemain »: which shift is left, in every sentence. */
export function withdrawWhen(s: { date: string; startTime: string; endTime: string }, t: WithdrawTexts): { day: string; time: string } {
  const { nextDay, ...hours } = shiftHours(s.startTime, s.endTime)
  return { day: shiftDayInSentence(s.date), time: t(nextDay ? "hoursNextDay" : "hours", hours) }
}

type WithdrawnShift = { label: string; date: string; startTime: string; endTime: string }

/** The page status after a withdrawal; the event is named when the page lists several of them (#1429). */
export function withdrawDoneText(status: string, s: WithdrawnShift, t: WithdrawTexts, event?: string): string {
  const values = { shift: s.label, ...withdrawWhen(s, t) }
  const kind = withdrawKind(status)
  return event ? t(`${kind}.doneForEvent`, { ...values, event }) : t(`${kind}.done`, values)
}

export type WithdrawFailure = { status?: number; network?: boolean; error?: string; reason?: SelfCancelReason }

const isReason = (r: unknown): r is SelfCancelReason => r === "ended" || r === "started" || r === "deadline"

/**
 * Why a withdrawal failed. Each one says that nothing was withdrawn, since the card stays; a 404
 * means the registration is already gone, so reloading is the way forward. Past the deadline or the
 * shift's start (409, #946) the server gives a reason: its own sentence is only for one unknown here.
 * `team` is the association's name (« préviens directement Les Amis »), said for an activity (#2049).
 */
export function withdrawFailureText(i: WithdrawFailure, t: WithdrawTexts, team: string): string {
  if (i.status === 409) return isReason(i.reason) ? t(`failure.${i.reason}`, { team }) : i.error?.trim() || t("failure.closed")
  if (i.network) return t("failure.network")
  if (i.status === 404) return t("failure.notFound")
  if (i.status === 429) return t("failure.tooMany")
  return t("failure.other")
}

/** Under a confirmed shift with an earlier deadline still ahead. */
export const cancelUntil = (deadline: Date, timeZone: string, t: WithdrawTexts): string => t("until", instantParts(deadline, timeZone))

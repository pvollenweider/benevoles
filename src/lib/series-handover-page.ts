// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Which sentence of messages/fr/handover.json the page where a person takes over a series says
 * (#1923, lot 5d-3b), apart from the screen so it can be tested. Pure, safe in the browser.
 */

import type { useTranslations } from "next-intl"
import { clockTime } from "@/lib/gantt-utils"
import { absenceDay } from "@/lib/volunteer-absence-copy"
import type { SignupErrorTexts } from "@/lib/form-errors"
import type { HandoverRefusal } from "@/lib/series-handover"
import type { HandoverProfileError } from "@/lib/series-handover-profile"
import { answerProblemText } from "@/lib/signup-error-texts"
import { compareCodeUnits } from "@/lib/sort-order"

export type HandoverTexts = ReturnType<typeof useTranslations<"handover">>

export type HandoverPageState = "loading" | "offer" | "waiting" | "applied" | "refused_by_you" | "gone" | "too_many" | "offline"

const firstNameOf = (name: string) => name.trim().split(/\s+/)[0]

/** « Refuser la proposition ? Thomas recevra un email pour le savoir. »: first name only, no gendered word. */
export function refuseQuestion(holderName: string, t: HandoverTexts): string {
  const name = firstNameOf(holderName)
  return name ? t("refuse.question", { name }) : t("refuse.questionUnnamed")
}

/** « Bar, de 18:00 à 22:00 », the slot that passes. */
export function slotLine(o: { roleName: string; startTime: string; endTime: string }, t: HandoverTexts): string {
  return t("offer.slot", { role: o.roleName, start: clockTime(o.startTime), end: clockTime(o.endTime) })
}

export function dayLine(day: string, today: string): string {
  const d = absenceDay(day, today)
  return d.charAt(0).toUpperCase() + d.slice(1)
}

const dayList = (days: string[], today: string) => days.map((d) => absenceDay(d, today)).join(", ")

export function keptSentence(days: string[], name: string, today: string, t: HandoverTexts): string | null {
  return days.length === 0 ? null : t("offer.kept", { count: days.length, name, days: dayList(days, today) })
}

export function droppedSentence(days: string[], today: string, t: HandoverTexts): string | null {
  return days.length === 0 ? null : t("offer.dropped", { count: days.length, days: dayList(days, today) })
}

/** What accepting would do, read before « Accepter ». */
export function previewSentences(p: { count: number; holderName: string; needsApproval: boolean }, t: HandoverTexts): string[] {
  return [t("outcome.dates", { count: p.count, name: firstNameOf(p.holderName) || p.holderName }), t(p.needsApproval ? "outcome.approval" : "outcome.now")]
}

/** Why the rules refuse; an activity has its own words for some (messages/fr/activity.json). */
export function refusalText(reason: HandoverRefusal, t: HandoverTexts): string {
  return t(t.has(`refused.${reason}`) ? `refused.${reason}` : "refused.member_gone")
}

/** What to correct in a field or an answer; `french` when only the server's sentence can say it. */
export function profileErrorText(e: HandoverProfileError, t: HandoverTexts, tErrors: SignupErrorTexts): { text: string; french: boolean } {
  if ("questionId" in e) return e.question !== undefined && e.problem ? { text: answerProblemText(e.question, e.problem, tErrors), french: false } : { text: e.message, french: true }
  return e.code && t.has(`profile.${e.code}`) ? { text: t(`profile.${e.code}`, { max: String(e.max) }), french: false } : { text: e.message, french: true }
}

/** The dates after a change: each marked when it is new or no longer passes (never color alone). */
export function datesWithChanges(before: string[], after: string[]): { day: string; mark: "new" | "removed" | null }[] {
  const was = new Set(before)
  const is = new Set(after)
  const all = [...new Set([...before, ...after])].sort(compareCodeUnits)
  return all.map((day) => ({ day, mark: !was.has(day) ? "new" : !is.has(day) ? "removed" : null }))
}

/** The tab's title for a state. */
export function documentTitleFor(state: HandoverPageState, t: HandoverTexts, holderName?: string): string {
  if (state === "offer") return holderName ? t("titles.offer", { name: holderName }) : t("titles.loading")
  return t(`titles.${state}`)
}

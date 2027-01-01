// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { clockText } from "@/i18n/clock"
import { currentLocale } from "@/i18n/current"
import { serverTexts } from "@/i18n/answers"
import type { AlertOutcome } from "./address-alert"
import { dateText } from "./dates"

const say = serverTexts("memberAnswers")

/**
 * What the recorded history says about this address, as a fact and nothing more: how many emails
 * it refused and since when, inside the retention window. Null for a single refusal (the alert
 * itself says it). Never « no email ever arrived »: the history is 30 days deep and an accepted
 * email proves nothing either way, so that claim could be false.
 */
export function refusalsText(outcomes: AlertOutcome[], timeZone: string): string | null {
  const rejected = outcomes.filter((o) => o.outcome === "rejected_permanent").sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  if (rejected.length < 2) return null
  const since = dateText(rejected[0].createdAt, currentLocale(), { timeZone, day: "numeric", month: "long" })
  const confirmation = rejected.some((o) => o.kind === "registration_confirmation")
  return say(`alert.${confirmation ? "refusalsConfirmation" : "refusals"}`, { count: String(rejected.length), since })
}

const hour = (t: string) => {
  const [h, m = "00"] = t.split(":")
  return clockText(Number.parseInt(h, 10), Number(m), { spaced: true })
}

/**
 * « aujourd'hui, vendredi 27 novembre, de 14 h à 16 h » in the organisation's zone. « aujourd'hui »
 * and « demain » come first: they are what makes an organiser pick up the phone.
 */
export function alertWhenText(shift: { startsAt: Date; startTime: string; endTime: string }, now: Date, timeZone: string): string {
  const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d)
  const start = dayKey(shift.startsAt)
  const key = start === dayKey(now) ? "today" : start === dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000)) ? "tomorrow" : "later"
  return say(`alert.${key}`, { day: dateText(shift.startsAt, currentLocale(), { timeZone, weekday: "long", day: "numeric", month: "long" }), start: hour(shift.startTime), end: hour(shift.endTime) })
}

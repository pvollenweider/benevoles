// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Messages } from "@/i18n/messages"
import { absenceDayWithYear, type SignupAbsence, type SignupAbsenceHit } from "./volunteer-absence-copy"

type Say = (key: keyof Messages["signupAbsence"], values: Record<string, string | number>) => string

/**
 * The reminder of a sign-up made on days the person said they would be away (#1923), one
 * paragraph per situation: the places and requests, the waiting list (no place is offered during
 * an absence, src/lib/waitlist.ts), then what to do if they come back earlier. The sign-up stands
 * (the person decides); nothing changes the absence. Read from messages/fr/signup/signup-absence.json
 * (#648) by the confirmation page and, in one paragraph, by the emails.
 */
export function signupAbsenceTexts({ held, waiting, organizationName }: SignupAbsence, say: Say, locale: string, team: string): string[] {
  const list = new Intl.ListFormat(locale, { type: "conjunction" })
  const facts = (hits: readonly SignupAbsenceHit[], key: "held" | "waiting") => hits.map((h) => {
    const days = list.format(h.days.map((d) => say("day", { day: absenceDayWithYear(d) })))
    const span = say(h.fromDay === h.untilDay ? "oneDay" : "span", { from: absenceDayWithYear(h.fromDay), until: absenceDayWithYear(h.untilDay) })
    return say(key, { days: `${days.charAt(0).toUpperCase()}${days.slice(1)}`, count: h.days.length, span })
  }).join(" ")

  const out: string[] = []
  if (held.length > 0) out.push(say("heldAdvice", { facts: facts(held, "held"), team }))
  if (waiting.length > 0) out.push(say("waitingAdvice", { facts: facts(waiting, "waiting"), count: waiting.reduce((n, h) => n + h.days.length, 0) }))
  if (out.length > 0) out.push(organizationName ? say("backEarlier", { organizationName }) : say("backEarlierUnnamed", {}))
  return out
}

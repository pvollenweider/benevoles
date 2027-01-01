// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { unionLength } from "./interval-union"
import { fmtDuration, type AllowedOverlapNotice, type Gap, type RecapShift } from "./signup-recap"

/** Which sentence of messages/fr/signup/signup-form.json the sign-up form and its recap say (#648). */
export type SignupFormTexts = ReturnType<typeof useTranslations<"signupForm">>

/** What sits between two consecutive shifts of the recap; null on another day. */
export function gapText(gap: Gap, t: SignupFormTexts): string | null {
  if (gap.kind === "other_day") return null
  return gap.kind === "back_to_back" ? t("recap.gap.back_to_back") : t(`recap.gap.${gap.kind}`, { duration: fmtDuration(gap.minutes) })
}

/** One allowed overlap as a short fact (#1467), naming the shifts, without the advice. */
export function allowedOverlapText(n: AllowedOverlapNotice, t: SignupFormTexts): string {
  const duration = fmtDuration(n.minutes)
  if (n.kind === "held") return t("recap.fact.held", { shift: n.label, duration })
  const [first, second] = n.names
  return first === second ? t("recap.fact.same", { shift: first, duration }) : t("recap.fact.two", { first, second, duration })
}

/** « 2 créneaux, 5 h au total »: time on two shifts at once (a cumulable role, #986) counts once. */
export function totalText(sorted: RecapShift[], t: SignupFormTexts): string {
  const minutes = unionLength(sorted.map((s) => ({ start: s.startAbs, end: s.endAbs })))
  return t("recap.total", { count: sorted.length, duration: fmtDuration(minutes) })
}

/** The personal data the form will send, worded for the volunteer; the event's questions by their label (#483). */
export function sharedDataText(opts: { requirePhone: boolean; phoneGiven: boolean; needsBirthDate: boolean; commentGiven: boolean; answeredQuestions?: string[] }, t: SignupFormTexts): string {
  const list = [t("recap.shared.name"), t("recap.shared.email")]
  if (opts.requirePhone || opts.phoneGiven) list.push(t("recap.shared.phone"))
  if (opts.needsBirthDate) list.push(t("recap.shared.birthDate"))
  if (opts.commentGiven) list.push(t("recap.shared.comment"))
  for (const question of opts.answeredQuestions ?? []) list.push(t("recap.shared.answer", { question }))
  return t("recap.shared.only", { list: list.join(", ") })
}

/** The hint under the birth date field: the shifts with a minimum age, and the minors' protection. */
export function birthDateText(ageGated: { label: string; minAge: number | null }[], minorsProtected: boolean, t: SignupFormTexts): string {
  const shifts = ageGated.map((s) => t("birthDate.shift", { shift: s.label, age: String(s.minAge) })).join(", ")
  if (!minorsProtected) return t("birthDate.forShifts", { shifts })
  return shifts ? t("birthDate.forShiftsAndMinors", { shifts }) : t("birthDate.forMinors")
}

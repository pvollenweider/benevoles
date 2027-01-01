// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { clockText } from "@/i18n/clock"
import type { useTranslations } from "next-intl"
import { absenceDay, absenceLineText, type AbsenceLine } from "@/lib/volunteer-absence-copy"
import type { AbsenceRange } from "@/lib/volunteer-absence"
import { textForCode } from "./text-for-code"

type Texts = ReturnType<typeof useTranslations<"memberAbsences">>

/**
 * Which sentence of messages/fr/members/member-absences.json the member page says of a member's
 * long absences (#1923, lot 5c). Formal
 * (« vous »), like the rest of the admin. Never promises an email it cannot confirm: the result
 * says whether one was queued.
 */

/** The guide's section, after the intro (critique F11). */
export const MEMBER_ABSENCE_DOC_LINK = "/doc/gerer-les-membres#enregistrer-l-absence-d-un-membre"

/** « 17h », « 17h30 ». */
export function hourLabel(time: string): string {
  const [h, m] = time.split(":")
  return clockText(Number(h), Number(m ?? 0))
}

export type MemberAbsenceLine = { day: string; eventTitle: string; roleName: string; startTime: string; endTime: string; status?: string }

/**
 * One registration of the preview in parts, as the volunteer's (critique F3, F8): « Jeudi 12 mars »,
 * then « de 17h à 20h », the event, the poste, and the state only when it is not a confirmed place.
 */
export function memberAbsenceLineParts(t: Texts, line: MemberAbsenceLine, today: string): AbsenceLine {
  const day = absenceDay(line.day, today)
  return {
    date: `${day.charAt(0).toUpperCase()}${day.slice(1)}`,
    details: [t("hours", { from: hourLabel(line.startTime), until: hourLabel(line.endTime) }), line.eventTitle, line.roleName],
    status: line.status && line.status !== "active" ? textForCode(t, "status", line.status) : null,
  }
}

/** « Jeudi 12 mars, de 17h à 20h, Épicerie, Caisse ». */
export function memberAbsenceLine(t: Texts, line: MemberAbsenceLine, today: string): string {
  return absenceLineText(memberAbsenceLineParts(t, line, today))
}

/** What the absence does besides the cancellations, said first in the preview (Codex). */
export function memberAbsenceEffects(t: Texts, hasSeries: boolean): string {
  return t(hasSeries ? "effects.series" : "effects.plain")
}

/** Whether the member hears of it (critique F13), said before confirming. */
export function memberAbsenceEmailLine(t: Texts, memberName: string, hasEmail: boolean): string {
  return hasEmail ? t("email.sent", { name: memberName }) : t("email.none")
}

export function memberAbsenceOrigin(t: Texts, createdByType: string): string {
  return t(createdByType === "admin" ? "origin.admin" : "origin.member")
}

/** The result, as the server returned it: what went, what stays, whether the member is emailed. */
export function memberAbsenceSaved(t: Texts, range: AbsenceRange, today: string, cancelled: number, kept: number, changed: boolean, emailQueued: boolean): string {
  const length = range.fromDay === range.untilDay ? "one" : "span"
  const lead = t(`saved.${changed ? "changed" : "new"}.${length}`, { from: absenceDay(range.fromDay, today), until: absenceDay(range.untilDay, today) })
  return `${lead} ${t("saved.cancelled", { count: cancelled })} ${kept > 0 ? t("saved.kept", { count: kept }) : memberAbsenceMailLine(t, emailQueued)}`
}

/** After the kept dates' list, when there is one. */
export function memberAbsenceMailLine(t: Texts, emailQueued: boolean): string {
  return t(emailQueued ? "saved.emailed" : "saved.notEmailed")
}

/** Before « Confirmer l'absence » when dates go: what cannot be undone. Null when nothing goes. */
export function memberAbsenceConfirmWarning(t: Texts, count: number): string | null {
  return count === 0 ? null : t("warning", { count })
}

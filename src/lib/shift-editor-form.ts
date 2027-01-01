// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { insideSentence } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dayLabel } from "./action-recap"
import { fmtHour } from "./registrations-list"

type FieldTexts = ReturnType<typeof useTranslations<"shiftFields">>

/**
 * Wording and checks of the shift editor (#554), apart from the component so they can be tested:
 * which required fields are missing, their messages, and the announcement after a save.
 */

export type ShiftField = "roleName" | "date" | "startTime" | "endTime" | "capacity"

/** The required fields, in the order of the form (the first missing one gets focus). */
export const SHIFT_REQUIRED_FIELDS: readonly ShiftField[] = ["roleName", "date", "startTime", "endTime", "capacity"]



type RequiredValues = Record<ShiftField, string | number | null | undefined>

/** The required fields left empty (blank counts as empty: « » is not a role), in form order. */
export function missingShiftFields(form: RequiredValues): ShiftField[] {
  return SHIFT_REQUIRED_FIELDS.filter((f) => String(form[f] ?? "").trim() === "")
}

/** « À remplir : le poste, la date et l'heure de fin. » An empty string when nothing is missing. */
export function missingFieldsSummary(t: FieldTexts, fields: readonly ShiftField[]): string {
  if (fields.length === 0) return ""
  const names = fields.map((f) => t(`names.${f}`))
  const last = names.pop()!
  return names.length === 0 ? t("missing", { field: last }) : t("missingMany", { fields: names.join(", "), last })
}

/**
 * The announcement after a save, read aloud as words: « Créneau ajouté : Bar, samedi 4 juillet,
 * de 10h à 12h. » The label is said only when it differs from the role. `date` may be a day
 * (2026-07-04) or the ISO date-time the API returns.
 */
export function shiftSavedMessage(
  t: ReturnType<typeof useTranslations<"shiftList">>,
  kind: "added" | "edited",
  s: { roleName: string; label?: string | null; date: string; startTime: string; endTime: string },
): string {
  const day = dayLabel(s.date.slice(0, 10))
  const label = s.label?.trim()
  const name = label && label !== s.roleName ? `${s.roleName}, ${label}` : s.roleName
  return t(`saved.${kind}`, { name, day: insideSentence(day), start: fmtHour(s.startTime), end: fmtHour(s.endTime) })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The words for the stored values of a logged change (#929): « statut : liste d'attente →
 * place proposée » instead of « waiting → offered ». Same wording as the rest of the admin UI
 * (StatusBadge, RegistrationRow's source, ShiftsManager), lowercased because the value sits in
 * the middle of a change line. They are in the catalogue (eventLogEntries, « values »).
 *
 * Only display: the stored log and its CSV/JSON exports keep the raw values.
 */
import type { useTranslations } from "next-intl"
import { textForCode } from "./text-for-code"

export type LogTexts = ReturnType<typeof useTranslations<"eventLogEntries">>

/** The fields whose values are codes, and their words. */
const VALUES: Record<string, string> = {
  kind: "kind",
  source: "source",
  publicStatus: "publicStatus",
  publicShiftView: "publicShiftView",
  reminderRulesMode: "reminderRulesMode",
  rosterName: "rosterName",
  rosterAudience: "rosterAudience",
  swapStatus: "swapStatus",
  swapReason: "swapReason",
  attendance: "attendance",
}

/**
 * The words of `value` for the logged `field`, or undefined when there is none (unknown field or
 * value: the caller shows the raw value). `status` is shared by shifts and registrations;
 * `entityType` picks the right list, which matters for the agreement of « annulé(e) ». Without
 * it, a value is looked up in the registration list first, then in the shift list.
 */
export function logValueLabel(t: LogTexts, field: string, value: unknown, entityType?: string): string | undefined {
  if (typeof value !== "string") return undefined
  if (field === "status") {
    const registration = entityType === "Shift" ? undefined : textForCode(t, "values.registrationStatus", value)
    return registration ?? (entityType === "Registration" ? undefined : textForCode(t, "values.shiftStatus", value))
  }
  return Object.hasOwn(VALUES, field) ? textForCode(t, `values.${VALUES[field]}`, value) : undefined
}

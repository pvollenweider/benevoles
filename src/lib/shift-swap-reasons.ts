// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import type { SwapEndReason } from "./shift-swaps"

/**
 * Why a swap cannot happen (messages/fr/personal/shift-swaps.json, `reason`), in the volunteers' register.
 * Never names the other person's mission nor which of the two plans breaks a rule: « Cet échange
 * crée un conflit d'horaire » is enough. Volunteers see sectors only on a sign-up page grouped by
 * sector (#1469), never in swaps (#1175): the words say the postes, not why. Several codes share a
 * sentence.
 */
type SwapTexts = ReturnType<typeof useTranslations<"shiftSwaps">>

export const SWAP_REASON_TEXTS = {
  overlap: "overlap",
  role_limit: "role_limit",
  min_age: "conditions",
  reserved: "conditions",
  already_on_shift: "already_on_shift",
  deadline: "deadline",
  volunteer_gone: "unconfirmed",
  registration_gone: "unconfirmed",
  not_confirmed: "unconfirmed",
  shift_cancelled: "shift_cancelled",
  shift_changed: "shift_changed",
  link_revoked: "link_revoked",
  option_off: "option_off",
  organiser: "organiser",
  assigned_only: "assigned_only",
  other_poste: "other_poste",
  other_sector: "other_sector",
  sector_changed: "sector_changed",
  not_possible: "not_possible",
  same_person: "cannot",
  same_registration: "cannot",
  same_shift: "cannot",
  other_event: "cannot",
  workload_continuous: "workload_continuous",
  workload_daily: "workload_daily",
  workload_event: "workload_event",
  workload_rest: "workload_rest",
  workload_idle: "workload_idle",
  workload_incomplete: "workload_incomplete",
  workload_offday: "workload_offday",
  workload_meal: "workload_meal",
  workload_travel: "workload_travel",
  workload_places: "workload_places",
  workload_birthdate: "workload_birthdate",
} as const satisfies Record<SwapEndReason, string>

export type SwapReasonKey = (typeof SWAP_REASON_TEXTS)[SwapEndReason]

/**
 * What a volunteer's page receives of the reason a request ended: the sentence's key, never the
 * code. « conditions » covers a minimum age and a reserved poste on purpose: the code would tell
 * which one stopped the other person.
 */
export function swapReasonKey(code: string | null): SwapReasonKey | null {
  return code !== null && Object.hasOwn(SWAP_REASON_TEXTS, code) ? SWAP_REASON_TEXTS[code as SwapEndReason] : null
}

/** The page's sentence for a reason the server names; null for one it does not know. */
export function swapReasonText(code: unknown, t: SwapTexts): string | null {
  return typeof code === "string" && Object.hasOwn(SWAP_REASON_TEXTS, code) ? t(`reason.${SWAP_REASON_TEXTS[code as SwapEndReason]}`) : null
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Arriving on « Mes inscriptions » from the email « Confirme : venir chaque mardi » (#1921): the
 * link names the registration the series was asked from (`?serie=`). The page opens that slot's
 * offer panel, or says calmly why there is nothing to confirm. Pure: the page passes its data.
 */

import { seriesDay } from "@/lib/registration-series-copy"

export const SERIES_ARRIVAL_PARAM = "serie"

type Reg = { id: string; seriesId?: string | null; shift: { startTime: string; recurrenceId?: string | null } }
type Offer = { registrationId: string; ruleId: string; startTime: string }

export type SeriesArrival =
  | { kind: "open"; registrationId: string }
  | { kind: "in_place" }
  | { kind: "gone" }

export function seriesArrival(asked: string, data: { registrations: Reg[]; seriesOffers?: Offer[]; series?: { id: string }[] }): SeriesArrival {
  const offers = data.seriesOffers ?? []
  const direct = offers.find((o) => o.registrationId === asked)
  if (direct) return { kind: "open", registrationId: direct.registrationId }
  const reg = data.registrations.find((r) => r.id === asked)
  if (reg?.seriesId && (data.series ?? []).some((s) => s.id === reg.seriesId)) return { kind: "in_place" }
  // The offer sits on the slot's next date the person holds: an earlier one, held before this sign-up.
  // Same rule and slot only: two roles at the same hours stay apart.
  if (reg?.shift.recurrenceId) {
    const same = offers.find((o) => o.ruleId === reg.shift.recurrenceId && o.startTime === reg.shift.startTime)
    if (same) return { kind: "open", registrationId: same.registrationId }
  }
  return { kind: "gone" }
}

/** Said in the page's status region, and shown, when the panel does not open, or opens without focus. */
export function seriesArrivalNote(a: SeriesArrival, focused: boolean): string | null {
  if (a.kind === "in_place") return "Ta série est déjà en place : tu la retrouves dans tes créneaux."
  if (a.kind === "gone") return "Cette série n'est plus proposée : la date est passée, l'inscription a été annulée ou les inscriptions sont fermées."
  return focused ? null : "Ta demande de série est ouverte plus bas, sous ta date : vérifie les dates, puis confirme."
}

/** Shown at the top of the panel opened from the email: why it is open, and from which date (the card's top may be scrolled away). */
export function seriesArrivalIntro(firstDay: string): string {
  return `Tu l'as demandé en t'inscrivant pour le ${seriesDay(firstDay)}. Rien n'est réservé après cette date tant que tu ne confirmes pas.`
}

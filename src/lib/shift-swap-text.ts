// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dayLabel, spokenTimeRange } from "./spoken-time"
import type { SwapShiftView } from "./shift-swap-view"

/**
 * How a shift is written in a swap (#1174), on the volunteer's personal page and the organisers'
 * screens, and the words of the organisers' option (« vous »). The volunteers' texts are in
 * messages/fr/shift-swaps.json. Pure: client components import it.
 */

export const SWAPS_SECTION_ID = "echanges"

/** « samedi 4 juillet, de 10h à 12h »: a shift's day and hours, in words. */
export function swapWhen(s: Pick<SwapShiftView, "date" | "startTime" | "endTime">): string {
  const day = dayLabel(s.date)
  return `${day.charAt(0).toLowerCase()}${day.slice(1)}, ${spokenTimeRange(s.startTime, s.endTime)}`
}

/** « Bar, Soir » or « Bar »: the poste and the shift's own label when it differs. */
export function swapMission(s: Pick<SwapShiftView, "roleName" | "label">): string {
  return s.label && s.label !== s.roleName ? `${s.roleName}, ${s.label}` : s.roleName
}

/** The organisers' event option. */
export const SWAPS_OPTION_LABEL = "Autoriser les demandes d'échange de créneaux"
export const SWAPS_APPROVAL_LABEL = "Valider chaque échange"
export const SWAPS_OPTION_HINT = "Deux bénévoles confirmés sur le même poste, ou sur deux postes du même secteur si l'événement range ses postes par secteurs, peuvent échanger leurs créneaux depuis leur page « Mes inscriptions ». Un échange qui touche un créneau « sur validation » attend toujours votre accord."
export const SWAPS_APPROVAL_HINT = "Chaque échange attend votre accord, même entre deux créneaux ordinaires. Vous le validez dans la page Inscriptions."

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import frWaitlistSteps from "../../messages/fr/waitlist-steps.json"

/**
 * The waitlist explained in plain words (#374), once, for every surface: the sign-up page, the
 * success page, the personal page, the emails and the volunteer guide. What it is, how the
 * order is set, how long an offer lasts, how to accept, what happens without an answer.
 */

/**
 * How long an offered spot stays reserved, in hours, cut short at the shift's start; a spot freed
 * less than an hour before the start is not offered (#946, see waitlistOfferExpiry).
 */
export const WAITLIST_OFFER_HOURS = 24

/** The French steps of the catalogue, for the pages not converted yet (#648). */
export const WAITLIST_STEPS: readonly string[] = Object.values(frWaitlistSteps).map((step) => step.replace("{hours}", String(WAITLIST_OFFER_HOURS)))

export type WaitlistState = { status: string; waitingPosition?: number | null; waitingExpiresAt?: string | Date | null }

/** The label of a registration's waitlist state, or null when it's a firm registration. */
export function waitlistLabel(r: WaitlistState): string | null {
  if (r.status === "waiting") return r.waitingPosition ? `Liste d'attente · position ${r.waitingPosition}` : "Liste d'attente"
  if (r.status === "offered") return "Une place t'est proposée"
  if (r.status === "requested") return "Demande envoyée · en attente de réponse"
  return null
}

/** « Confirme avant le … » for an offered spot, in the organization's time zone. */
export function offerDeadline(expiresAt: string | Date | null | undefined, timeZone: string): string | null {
  if (!expiresAt) return null
  const d = new Date(expiresAt)
  if (Number.isNaN(d.getTime())) return null
  const day = d.toLocaleDateString("fr-FR", { timeZone, weekday: "long", day: "numeric", month: "long" })
  const time = d.toLocaleTimeString("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" })
  return `Confirme avant ${day} à ${time}, sinon la place passe à la personne suivante.`
}

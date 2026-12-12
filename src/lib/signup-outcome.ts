// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * What the success page says after a sign-up: a confirmed place, the waitlist, or a request on a
 * « Sur validation » shift (#484), which is not a place and must never read like one.
 */

import { WAITLIST_OFFER_HOURS } from "./waitlist-copy"

export type SignupOutcome = {
  waitlist: boolean
  /** Shifts on a waiting list in a sign-up that also got places or requests (`waitlist` is false then). */
  waitlisted: number
  requested: number
  active: number
  /** The event asks for the address to be proven before the places become firm (#1253). */
  emailConfirmation: boolean
  /** Held places and waitlist intents of that pending request, and its deadline. */
  held: number
  waiting: number
  expiresAt: string | null
  timeZone: string | null
}

export function readOutcome(params: { get(name: string): string | null }): SignupOutcome {
  const n = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : 0)
  return {
    waitlist: params.get("waitlist") === "1",
    waitlisted: n(params.get("waitlisted")),
    requested: n(params.get("requested")),
    active: n(params.get("active")),
    emailConfirmation: params.get("confirm") === "1",
    held: n(params.get("held")),
    waiting: n(params.get("waiting")),
    expiresAt: params.get("expires"),
    timeZone: params.get("tz"),
  }
}

export function outcomeHeading(o: SignupOutcome): string {
  if (o.emailConfirmation) return "Vérifie tes emails"
  if (o.waitlist) return "Tu es sur la liste d'attente !"
  if (o.requested > 0 && o.active === 0) return o.requested > 1 ? "Demandes envoyées" : "Demande envoyée"
  return "Inscription confirmée !"
}

/** The request notice, or null when nothing is waiting for the organizer's decision. */
export function requestNotice(o: SignupOutcome): string | null {
  if (o.requested === 0) return null
  const which = o.requested > 1 ? `${o.requested} créneaux sont sur validation` : "Ce créneau est sur validation"
  // Other shifts beside the requests (places, or a waiting list): « un de tes créneaux », never « ce créneau ».
  const lead = o.active > 0 || o.waitlisted > 0 ? (o.requested > 1 ? `${o.requested} de tes créneaux sont sur validation` : "Un de tes créneaux est sur validation") : which
  return `${lead} : ce n'est pas encore une inscription confirmée. La place t'est réservée le temps que l'organisation réponde, et tu recevras un email avec sa réponse.`
}

/**
 * The waiting-list notice of a sign-up that got places too, or null. When every shift is on a
 * waiting list the whole page is about it (heading and « Comment ça marche »), so nothing is added.
 * Without it, « Inscription confirmée ! » read as if every chosen shift were a place.
 */
export function waitlistNotice(o: SignupOutcome): string | null {
  if (o.waitlist || o.waitlisted === 0) return null
  const lead = o.waitlisted > 1
    ? `${o.waitlisted} de tes créneaux sont complets : pour ces créneaux, tu es sur la liste d'attente, ce ne sont pas encore des places confirmées.`
    : "Un de tes créneaux est complet : pour ce créneau, tu es sur la liste d'attente, ce n'est pas encore une place confirmée."
  return `${lead} Si une place se libère, tu recevras un email et tu auras ${WAITLIST_OFFER_HOURS} heures pour la prendre.`
}

/**
 * A sign-up without proof of the address (AUTHZ-01): the page can't say what happened, the server
 * answers the same whether it was recorded or not. The emails say it: the confirmation, or why it
 * was not recorded. No celebration, no place or request claimed.
 */
export const UNPROVEN_HEADING = "Demande d'inscription reçue"
export const UNPROVEN_TEXT = "Merci pour ton engagement. Vérifie tes emails, y compris les courriers indésirables : tu y trouveras la suite donnée à ta demande."
export const UNPROVEN_RETRY_TEXT = "Si tu viens de réessayer, consulte aussi les emails déjà reçus."

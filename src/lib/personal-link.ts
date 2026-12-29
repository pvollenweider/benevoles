// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The personal link explained (#376): what it gives access to, that it must stay private, when
 * it was last emailed, how to get a fresh one, and what to do when it doesn't work. Pure; the
 * personal page and its API use these words and rules.
 */

export const PERSONAL_LINK_NOTICE =
  "Ce lien personnel permet de voir, modifier et annuler tes inscriptions."

/** « Dernier email contenant ce lien : samedi 4 juillet à 10:30 » or null when never recorded. */
export function lastLinkEmailLabel(at: string | Date | null | undefined, timeZone: string): string | null {
  if (!at) return null
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return null
  const day = d.toLocaleDateString("fr-FR", { timeZone, weekday: "long", day: "numeric", month: "long" })
  const time = d.toLocaleTimeString("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" })
  return `Dernier email contenant ce lien : ${day} à ${time}.`
}

/**
 * Same answer whether the address is known or not: the page never confirms who is registered.
 * Nor does it claim an email left: a request over the per-volunteer throttle (LINK_REQUEST_LIMIT)
 * or the per-address cap (src/lib/notifications/send-limits.ts) sends nothing, silently. The
 * personal link is not replaced by a request, so the last one received keeps working. The form says
 * the same sentence from the catalogue (a test compares them; the event page must not load that file here).
 */
export const LINK_REQUEST_RESPONSE =
  "Demande enregistrée. Si une inscription existe à cette adresse, tu recevras un email avec ton lien personnel pour toutes tes inscriptions auprès de cette association. Rien reçu ? Regarde dans tes indésirables. Le dernier lien reçu reste valable. Après plusieurs demandes, attends une heure avant de redemander."

/**
 * From an old event page (#1429): the block « Retrouver toutes mes inscriptions » only emails the
 * organisation link. The answer never says whether the address exists, and never contains the link.
 */
export const ORG_LINK_EMAILED_RESPONSE =
  "Demande enregistrée : si une adresse email est enregistrée pour cette inscription, tu recevras le lien de toutes tes inscriptions auprès de cette association. Rien reçu ? Regarde dans tes indésirables."

/**
 * The same neutral answer when the per-volunteer throttle already sent one recently (#1429). It
 * never says whether an address exists, and carries a next step; the route keeps the same HTTP
 * status as a normal request so the answer cannot be used to tell the two cases apart.
 */
export const ORG_LINK_ALREADY_REQUESTED_RESPONSE =
  "Une demande a déjà été faite il y a peu. Si une adresse email est enregistrée, le lien de toutes tes inscriptions est dans ta boîte de réception ou tes indésirables. Réessaie dans une heure."

/** The renewal on the organisation page: an email is sent, the link is never returned on screen. */
export const ORG_LINK_RENEWED_RESPONSE =
  "Ton lien a été renouvelé : un email avec le nouveau lien vient de partir. L'ancien lien ne fonctionne plus."

/**
 * From the personal page: the throttle has its own answer (LINK_THROTTLED_RESPONSE), but the
 * per-address cap can still drop the email at delivery, so no « vient de partir ». The email
 * carries the link of this very page, which the request does not change.
 */
export const LINK_RESENT_RESPONSE =
  "Demande enregistrée : tu vas recevoir ce lien par email. Rien reçu ? Regarde dans tes indésirables. Le lien de cette page reste valable."

export const LINK_THROTTLED_RESPONSE =
  "Un email avec ton lien est déjà parti il y a peu. Vérifie ta boîte de réception et les courriers indésirables, puis réessaie dans une heure."

/** Requests per address and per hour; the same throttle as the re-send from the sign-up form. */
export const LINK_REQUEST_LIMIT = 3
export const LINK_REQUEST_WINDOW_MS = 60 * 60 * 1000

/** The guide pages behind these texts (content/guide/lien-personnel.md, checked by its test). */
export const PERSONAL_LINK_DOC_LINKS = {
  personalLink: "/doc/lien-personnel",
  lostLink: "/doc/lien-personnel#je-n-ai-plus-le-lien-vers-mes-inscriptions",
} as const

/**
 * Whether the event page offers « J'ai perdu mon lien personnel »: not in the organiser's
 * preview (nothing is sent from it), and not once this browser already holds a registration of
 * the event (its links are on the page).
 */
export function showsLostLinkEntry(o: { preview: boolean; sessionRegistrations: number }): boolean {
  return !o.preview && o.sessionRegistrations === 0
}

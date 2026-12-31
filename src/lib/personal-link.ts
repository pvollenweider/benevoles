// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The personal link (#376): when it was last emailed, what its API answers, and the rules of a
 * request. Pure. What the personal page says of it is in messages/fr/my-page.json.
 */

/** When the link was last emailed, « samedi 4 juillet à 10:30 », or null when never recorded. */
import { dateText } from "@/lib/dates"

export function lastLinkEmailMoment(at: string | Date | null | undefined, timeZone: string): string | null {
  if (!at) return null
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return null
  const day = dateText(d, "fr", { timeZone, weekday: "long", day: "numeric", month: "long" })
  const time = dateText(d, "fr", { timeZone, hour: "2-digit", minute: "2-digit" })
  return `${day} à ${time}`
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

/** The renewal on the organisation page: an email is sent, the link is never returned on screen. */
export const ORG_LINK_RENEWED_RESPONSE =
  "Ton lien a été renouvelé : un email avec le nouveau lien vient de partir. L'ancien lien ne fonctionne plus."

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

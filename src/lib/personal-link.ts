// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The personal link (#376): when it was last emailed, what its API answers, and the rules of a
 * request. Pure. What the personal page says of it is in messages/fr/personal/my-page.json.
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

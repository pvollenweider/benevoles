// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** Shared facts of VOLUNTEER_REGULAR_SIGNUP and VOLUNTEER_REGULAR_LEAVE: no import from a seed. */
export const regularFixture = {
  id: "video-epicerie",
  slug: "epicerie-montvert",
  name: "Épicerie de Montvert",
  eventSlug: "permanences",
  eventTitle: "Permanences de l'épicerie",
  role: "Caisse et accueil",
  /** describeWeekdays of the rule, as the product writes it. */
  rhythm: "le 2e jeudi du mois",
  startTime: "17:00",
  endTime: "19:30",
  people: {
    lea: { firstName: "Léa", email: "video.epicerie.lea@example.org" },
    nicolas: { firstName: "Nicolas", email: "video.epicerie.nicolas@example.org" },
    sarah: { firstName: "Sarah", email: "video.epicerie.sarah@example.org" },
  },
  /** Synthetic tokens of the isolated local database. */
  leaOrgToken: "demo-epicerie-lea-organisation-link-0001",
  nicolasToken: "demo-epicerie-nicolas-registration-0001",
} as const

export const REGULAR_PERSON_EMAIL = /^video\.epicerie\.[a-z]+@example\.org$/

/** January to June of the coming year: the narration names these months. */
export function regularSeason(now: Date): { from: string; until: string; absenceFrom: string } {
  const year = now.getUTCFullYear() + 1
  return { from: `${year}-01-01`, until: `${year}-06-30`, absenceFrom: `${year}-04-01` }
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { RegistrantWord } from "./statuses"

/**
 * How an organisation calls the people who sign up (#1919), on the pages they see and in their
 * emails: « bénévole » (default) or « membre ». A closed list, each word with its forms and, where
 * replacing the word would mean something else, a whole sentence of its own. Organiser screens,
 * guides, PDFs, the hours certificate and the « convention des bénévoles » never change.
 *
 * Pure and client-safe. In a client component, read the word with useRegistrantWord().
 */

export type { RegistrantWord }

const FORMS: Record<RegistrantWord, { one: string; many: string }> = {
  benevole: { one: "bénévole", many: "bénévoles" },
  membre: { one: "membre", many: "membres" },
}

/** The stored value, or the default for anything unknown or missing. */
export const registrantWordOf = (value: string | null | undefined): RegistrantWord => (value === "membre" ? "membre" : "benevole")

export const registrantForms = (word: RegistrantWord) => FORMS[word]

/** The title of the organisation's page, unless it has its own. */
export const orgHomeTitle = (word: RegistrantWord) => (word === "membre" ? "Nos événements" : "Bénévoles")

/** The data consent of the sign-up form. For « membre »: the shifts, never the membership itself. */
export function dataConsentText(word: RegistrantWord): string {
  const start = "J'accepte que l'association qui organise cet événement utilise mes données pour"
  return word === "membre" ? `${start} organiser ma participation à cet événement et aux suivants.` : `${start} gérer ses bénévoles, pour cet événement et les suivants.`
}

/** « {organisation} cherche … »: « cherche des membres » would read as a membership drive. */
export const lookingFor = (word: RegistrantWord) => (word === "membre" ? "cherche du monde" : "cherche des bénévoles")
export const wantedOn = (word: RegistrantWord, dates: string) => (word === "membre" ? `On cherche du monde ${dates}.` : `Bénévoles recherchés ${dates}.`)

/** The invitation email's first sentence (up to the event's title) and its preheader. */
export const inviteLead = (word: RegistrantWord) => (word === "membre" ? "On a besoin de toi pour" : "On a besoin de bénévoles géniaux comme toi pour")
export const inviteTeam = (word: RegistrantWord) => (word === "membre" ? "l'équipe" : "l'équipe bénévole")

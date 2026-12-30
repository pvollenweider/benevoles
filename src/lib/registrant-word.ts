// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { eventKindOf } from "./event-kind"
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

/** An activity (#2049) looks for nobody: its own sentences replace the ones built on the word. */
const isActivity = (kind?: string | null) => eventKindOf(kind) === "activite"

/** The title of the organisation's page, unless it has its own. `kind`: the organisation's default kind of event. */
export const orgHomeTitle = (word: RegistrantWord, kind?: string | null) => isActivity(kind) ? "Nos activités" : (word === "membre" ? "Nos événements" : "Bénévoles")

/** Under that title. */
export const orgHomeInvite = (kind?: string | null) => isActivity(kind) ? "Inscrivez-vous à nos activités" : "Inscrivez-vous pour aider lors de nos événements"

/** The places left in an event of that page. */
export const placesLeft = (count: number, kind?: string | null) => `${count} place${count > 1 ? "s" : ""} ${isActivity(kind) ? `disponible${count > 1 ? "s" : ""}` : "à pourvoir"}`

/** « {organisation} cherche … »: « cherche des membres » would read as a membership drive. */
const lookingFor = (word: RegistrantWord) => (word === "membre" ? "cherche du monde" : "cherche des bénévoles")

/** The first sentence of a shared event. */
export const eventLead = (e: { organizationName: string; title: string; dates: string; word: RegistrantWord; kind?: string | null }) => isActivity(e.kind)
  ? `${e.title}, ${e.dates}, avec ${e.organizationName}.`
  : `${e.organizationName} ${lookingFor(e.word)} pour ${e.title}, ${e.dates}.`

/** What the organisation's page is, before « : choisissez… ». */
export const orgHomeLead = (organizationName: string, word: RegistrantWord, kind?: string | null) => isActivity(kind)
  ? `${organizationName} : choisissez vos activités`
  : `${organizationName} ${lookingFor(word)} : choisissez vos créneaux`

export const wantedOn = (word: RegistrantWord, dates: string, kind?: string | null) => isActivity(kind) ? `Rendez-vous ${dates}.` : (word === "membre" ? `On cherche du monde ${dates}.` : `Bénévoles recherchés ${dates}.`)

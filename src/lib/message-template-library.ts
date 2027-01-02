// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The ready-made message library (#1414): 50 templates, grouped in the eleven categories below;
 * their words are in src/i18n/ready-made, one file per language. An organiser adds one to the organisation's templates and edits it like any other; nothing
 * is added without that action. Pure (no database access): imported by the client dialog and by tests.
 *
 * Every template follows the same rules: « tu », short sentences, one topic, no jargon, at most one
 * emoji (none here), phone-length. The only variables are the ones templateProblems() knows
 * ({prénom}, {événement}, {poste} for a role or shift audience, {créneau} for a shift one). Facts
 * the organiser must fill in are written `[à compléter : hint]` and block the send until replaced.
 * The personal link and the recipient's shifts are appended to every targeted email: the bodies
 * never repeat them. No template duplicates an automatic email (confirmation, reminders, shift
 * modified or cancelled, open shifts, waitlist offer).
 */

import type { InEachLanguage } from "@/i18n/locales"
import { readerTexts } from "@/i18n/current"
import english from "@/i18n/ready-made/en/message-library.json"
import french from "@/i18n/ready-made/fr/message-library.json"
import { CATEGORY_CODES, type CategoryKey, type TemplateCategory } from "./message-template-category"

// The categories are part of the library; re-exported so a reader of this file finds them here too.
export { LIBRARY_CATEGORIES } from "./message-template-category"

/** Suggested audience: the same kinds as a targeted message, without the sector and waitlist ones. */
export type LibraryAudience = "event" | "role" | "shift" | "invited_without_shift"

export type LibraryTemplate = {
  /** Stable identifier of the library entry. Never shown; names are what the organiser sees. */
  id: string
  name: string
  category: Exclude<TemplateCategory, "Autres">
  audience: LibraryAudience
  subject: string
  body: string
}

/** The entries in the library's order: identifier, category, suggested audience. */
const ENTRIES = [
  ["poste-a-completer", "recruit", "role"],
  ["fais-tourner-l-info", "recruit", "event"],
  ["invite-pas-encore-inscrit", "recruit", "invited_without_shift"],
  ["renfort-montage-demontage", "recruit", "event"],
  ["bienvenue-equipe", "welcome", "event"],
  ["premiere-fois", "welcome", "event"],
  ["session-accueil-formation", "welcome", "role"],
  ["groupe-discussion-equipe", "welcome", "event"],
  ["besoins-particuliers-accessibilite", "welcome", "event"],
  ["infos-pratiques-generales", "practical", "event"],
  ["point-de-rendez-vous", "practical", "event"],
  ["parking-acces", "practical", "event"],
  ["transports-covoiturage", "practical", "event"],
  ["repas-boissons", "practical", "event"],
  ["reunion-preparation", "practical", "event"],
  ["bracelet-accreditation", "practical", "event"],
  ["tenue-sombre-plateau", "clothing", "role"],
  ["chaussures-securite", "clothing", "role"],
  ["tenue-fournie", "clothing", "event"],
  ["materiel-a-apporter", "clothing", "role"],
  ["bar-cuisine-hygiene", "clothing", "role"],
  ["poste-de-nuit", "clothing", "shift"],
  ["autorisation-parentale", "framework", "event"],
  ["droit-a-image", "framework", "event"],
  ["prevention-harcelement", "framework", "event"],
  ["pas-alcool-service", "framework", "event"],
  ["planning-pret", "planning", "event"],
  ["verifie-creneaux-telephone", "planning", "event"],
  ["empechement-prevenir", "planning", "event"],
  ["correctif-message-precedent", "planning", "event"],
  ["alerte-meteo-pluie", "weather", "event"],
  ["alerte-meteo-chaleur", "weather", "event"],
  ["alerte-meteo-vent-orage", "weather", "event"],
  ["changement-lieu-rendez-vous", "weather", "event"],
  ["annulation", "weather", "event"],
  ["consignes-securite", "day", "event"],
  ["responsable-de-poste", "day", "role"],
  ["remplacement-urgent", "day", "shift"],
  ["malade-reste-chez-toi", "day", "event"],
  ["competence-recherchee", "resources", "event"],
  ["pret-materiel-vehicule", "resources", "event"],
  ["merci", "after", "event"],
  ["merci-equipe-poste", "after", "role"],
  ["soiree-benevoles", "after", "event"],
  ["ton-avis-compte", "after", "event"],
  ["photos", "after", "event"],
  ["materiel-badge-a-rendre", "after", "event"],
  ["rendez-vous-an-prochain", "after", "event"],
  ["planning-mois-ouvert", "series", "event"],
  ["permanence-non-couverte", "series", "event"],
] as const satisfies readonly (readonly [keyof typeof french.templates, CategoryKey, LibraryAudience])[]

const libraryIn = (words: typeof french): readonly LibraryTemplate[] => ENTRIES.map(([id, category, audience]) => {
  const { name, subject, body } = words.templates[id]
  return { id, name, category: CATEGORY_CODES[category], audience, subject, body: body.join("\n") }
})

const LIBRARY: InEachLanguage<readonly LibraryTemplate[]> = { fr: libraryIn(french), en: libraryIn(english) }

/** The library, in the reader's language. */
export const libraryTemplates = (): readonly LibraryTemplate[] => readerTexts(LIBRARY)

/** The library grouped by category, in the library's order. */
export function libraryByCategory(): { category: LibraryTemplate["category"]; templates: LibraryTemplate[] }[] {
  const groups = new Map<LibraryTemplate["category"], LibraryTemplate[]>()
  for (const template of libraryTemplates()) {
    const items = groups.get(template.category)
    if (items) items.push(template)
    else groups.set(template.category, [template])
  }
  return [...groups.entries()].map(([category, templates]) => ({ category, templates }))
}

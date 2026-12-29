// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * What organisers read about the shift roster (#1068): the record of the consent texts, the
 * settings' wording, and the display name's format (« Aline M. », printed and spoken). The
 * volunteers' texts are in messages/fr: shift-roster.json, signup-fields.json and
 * event-schedule.json. The rules (who may see, who is named, the counts, the consent texts'
 * versions and audiences) are in src/lib/shift-roster.ts.
 *
 * Pure and client-safe (no Prisma).
 */

// --- Consent texts and notices ---

/**
 * The first consent text (ROSTER_NOTICE_V1, 2026-10-21), no longer shown, kept for the record of
 * what was accepted under it: « J'accepte que les autres bénévoles confirmés de cet événement, y
 * compris ceux qui ne partagent aucun créneau avec moi, voient sur chacun de mes créneaux mon
 * prénom et l'initiale de mon nom (par exemple « Aline M. »), jusqu'à la fin de l'événement, pour
 * savoir avec qui ils seront et choisir leurs créneaux. »
 *
 * The second one (ROSTER_NOTICE_V2, 2026-10-21.2), no longer shown either: an optional checkbox,
 * « J'accepte que les bénévoles confirmés et les membres invités par l'organisation voient mon prénom
 * et l'initiale de mon nom (par exemple « Aline M. ») sur mes créneaux confirmés. », with a hint
 * (scope, until the end of the event, purpose, free choice, withdrawal, count).
 *
 * The current one (ROSTER_NOTICE_VERSION): a choice between the name, printed as it will be shown,
 * and « anonyme ». Who sees it, where, until when, minors and the count are in the guide linked
 * under it (ROSTER_DOC_LINKS). The organisation's word (#1919) changes « Bénévole anonyme » only.
 */

// --- The organisers' side ---

/**
 * The organisers' side (#1068): one short sentence and a link to the guide, which holds the
 * details (who never sees, minors, duration, people already registered, the duty to inform and a
 * message to send). The duty to inform is recalled on the publication page.
 */
export const ROSTER_SETTING_LABEL = "Montrer aux bénévoles qui est inscrit"
export const ROSTER_SETTING_HINT = "Les bénévoles confirmés et les membres invités voient le prénom et l'initiale de ceux qui l'acceptent."
/** Under the setting while it is on (also once the event is published), said when ticked. */
export const ROSTER_ENABLE_REMINDER = "Informez vos bénévoles, y compris les personnes déjà inscrites : leur place confirmée est comptée même si leur nom reste masqué."
/** The publication page's note, the setting on (the default for a new event) or off. */
export const ROSTER_PUBLISH_NOTE_ON = "« Qui est inscrit » est activé : prévenez vos bénévoles."
export const ROSTER_PUBLISH_NOTE = "« Qui est inscrit » est désactivé. L'activer, maintenant ou plus tard, ne change rien à la publication."
export const ROSTER_SETTING_LINK = "Modifier le paramètre « Qui est inscrit »"
/** The organisation's default for its new events (Paramètres, owners only). */
export const ROSTER_ORG_DEFAULT_LABEL = "Par défaut, montrer aux bénévoles qui est inscrit"
export const ROSTER_ORG_DEFAULT_HINT = "S'applique aux événements créés ensuite ; les événements existants conservent leur valeur actuelle."

/** The topic of the « En savoir plus » links (said to screen readers: « En savoir plus sur … »). */
export const ROSTER_DOC_TOPIC = "« Qui est inscrit »"
/**
 * Where « En savoir plus » leads, per screen: a heading of a unit of content/guide/
 * (src/lib/__tests__/shift-roster-doc-links.test.ts fails when one no longer exists).
 */
export const ROSTER_DOC_LINKS = {
  setting: "/doc/creer-un-evenement#activer-qui-est-inscrit-sur-un-evenement-qui-a-deja-des-inscrits",
  orgDefault: "/doc/personnaliser-l-organisation#qui-est-inscrit-parametre-par-defaut",
  publish: "/doc/creer-un-evenement#prevenir-les-benevoles-deja-inscrits",
  signup: "/doc/s-inscrire#choisir-ta-visibilite",
  personal: "/doc/ma-page-personnelle#qui-est-inscrit",
} as const

// --- The display name ---

/** « Aline M. »: the first name and the first letter of the last name, nothing more. Null without a first name. */
export function rosterDisplayName(firstName: string, lastName: string): string | null {
  const first = firstName.trim().replace(/\s+/g, " ")
  if (!first) return null
  // By code point, so an accented or astral first letter is kept whole.
  const initial = Array.from(lastName.trim())[0]
  return initial ? `${first} ${initial.toLocaleUpperCase("fr")}.` : first
}

/**
 * The display name as printed: a non-breaking space before the initial, so that « Léa F. » never
 * wraps between the first name and « F. ». Printed text only: rosterSpokenName and the API keep
 * the plain space.
 */
export function rosterVisibleName(displayName: string): string {
  return displayName.replace(/ (\S\.)$/u, "\u00a0$1")
}

/** How a screen reader should say a display name: « M. » alone is read « Monsieur » by French voices. */
export function rosterSpokenName(displayName: string): string {
  const parts = rosterNameParts(displayName)
  return parts ? `${parts.name}, initiale ${parts.initial}` : displayName
}

/** « Aline M. » as its two parts; null for a first name alone. */
export function rosterNameParts(displayName: string): { name: string; initial: string } | null {
  const m = displayName.match(/^(.*) (\S)\.$/u)
  return m && { name: m[1], initial: m[2] }
}

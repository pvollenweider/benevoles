// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** What volunteers and organisers read about the notes between teams (#1928). The rules are in team-notes.ts. */

import { registrantForms, type RegistrantWord } from "./registrant-word"
import { RETENTION_DAYS } from "./retention"
import { TEAM_NOTE_ACCESS_DAYS } from "./team-notes"

export const TEAM_NOTES_TITLE = "Les mots de l'équipe"
export const TEAM_NOTES_INTRO = "Une info pratique à partager entre les équipes d'un même poste. Toutes les personnes confirmées sur le poste et les organisateurs peuvent lire ces mots."
export const TEAM_NOTES_EMPTY = "Aucun mot pour l'instant."
export const TEAM_NOTE_LABEL = "Laisser un mot à l'équipe"
export const TEAM_NOTE_WARNING = "N'écris rien de personnel ou de sensible sur quelqu'un."
export const TEAM_NOTE_SUBMIT = "Laisser ce mot"
export const TEAM_NOTE_LATER = "Tu pourras laisser un mot dès le début de ton créneau."
export const TEAM_NOTE_POSTED = "Ton mot est enregistré."
export const TEAM_NOTE_DELETED = "Ton mot est supprimé."
export const TEAM_NOTE_FAILED = "Ton mot n'a pas pu être enregistré. Il est toujours dans le champ : réessaie."
export const TEAM_NOTE_DELETE_FAILED = "Ce mot n'a pas pu être supprimé. Réessaie."
export const TEAM_NOTE_UNNAMED = "Une personne de l'équipe"

/** What happens to the note, under the field: the signature, then how long it stays. */
export function teamNoteHint(signedAs: string | null, word: RegistrantWord = "benevole"): string {
  if (signedAs) return `Ton mot sera signé « ${signedAs} », puis effacé après ${RETENTION_DAYS.teamNote} jours.`
  return `Ton prénom ne sera pas montré aux autres ${registrantForms(word).many} ; les organisateurs verront ton nom. Le mot sera effacé après ${RETENTION_DAYS.teamNote} jours.`
}

export const TEAM_NOTES_SETTING_LABEL = "Mots entre équipes"
export const TEAM_NOTES_SETTING_HINT = `Les bénévoles d'un même poste se laissent un mot court d'un créneau à l'autre, depuis « Mes inscriptions ». Toute personne confirmée sur le poste les lit, jusqu'à ${TEAM_NOTE_ACCESS_DAYS} jours après son créneau. Vous les voyez dans Jour J et pouvez en supprimer ; ils sont effacés après ${RETENTION_DAYS.teamNote} jours. Personne n'est prévenu par email.`

export const TEAM_NOTES_ADMIN_TITLE = "Mots entre équipes"
export const TEAM_NOTES_ADMIN_INTRO = `Ce que les bénévoles d'un poste se laissent d'un créneau à l'autre. Un mot est effacé après ${RETENTION_DAYS.teamNote} jours.`

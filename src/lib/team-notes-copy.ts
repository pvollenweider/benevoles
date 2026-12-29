// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** What organisers read about the notes between teams (#1928); the volunteers' card is in messages/fr/team-notes.json. The rules are in team-notes.ts. */

import { RETENTION_DAYS } from "./retention"
import { TEAM_NOTE_ACCESS_DAYS, TEAM_NOTE_MAX, type TeamNoteProblem } from "./team-notes"

export const TEAM_NOTES_EMPTY = "Aucun mot pour l'instant."

export const TEAM_NOTES_SETTING_LABEL = "Mots entre équipes"
export const TEAM_NOTES_SETTING_HINT = `Les bénévoles d'un même poste se laissent un mot court d'un créneau à l'autre, depuis « Mes inscriptions ». Toute personne confirmée sur le poste les lit, jusqu'à ${TEAM_NOTE_ACCESS_DAYS} jours après son créneau. Vous les voyez dans Jour J, où vous pouvez en écrire un ou en supprimer ; ils sont effacés après ${RETENTION_DAYS.teamNote} jours. Personne n'est prévenu par email.`

export const TEAM_NOTES_ADMIN_TITLE = "Mots entre équipes"
export const TEAM_NOTES_ADMIN_INTRO = `Ce que les bénévoles d'un poste se laissent d'un créneau à l'autre, et ce que vous leur écrivez. Un mot est effacé après ${RETENTION_DAYS.teamNote} jours.`

/** The organisation's note to a poste, from « Jour J ». */
export const POSTE_NOTE_OPEN = "Écrire un mot à un poste"
export const POSTE_NOTE_LABEL = "Votre mot"
export const posteNoteHint = (orgName: string) => `Signé « ${orgName} ». L'équipe du poste le lit sur sa page « Mes inscriptions » ; aucun email ne part.`
export const POSTE_NOTE_SUBMIT = "Afficher ce mot"
export const POSTE_NOTE_RESUME = "Reprendre votre mot"
export const POSTE_NOTE_FAILED = "Ce mot n'a pas pu être enregistré. Il est toujours dans le champ : réessayez."
export const POSTE_NOTE_ERRORS: Record<TeamNoteProblem | "no_choice" | "off" | "no_poste", string> = {
  empty: "Écrivez d'abord votre mot.",
  too_long: `Votre mot est trop long : ${TEAM_NOTE_MAX} caractères au plus.`,
  no_choice: "Choisissez le poste.",
  off: "Les mots entre équipes sont désactivés pour cet événement.",
  no_poste: "Ce poste n'a plus de créneau à venir ni récent. Choisissez-en un autre.",
}
export const posteNoteShown = (roleName: string) => `Mot affiché pour l'équipe du poste « ${roleName} ».`

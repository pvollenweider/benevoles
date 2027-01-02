// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The guides that exist in English (#1981): the French file of content/guide/ and the English one of
 * content/en/guide/, by name. A guide that is not here is listed on the English pages under its title
 * of content/en/guide-titles.json, and leads to the French page. Pure, no imports: the browser reads
 * it for the links of the application (src/i18n/site-paths.ts). No English name is also a French one,
 * so a name alone says the language; a test checks it, and that each file of a pair exists.
 */
export const ENGLISH_GUIDES: Readonly<Record<string, string>> = {
  "trouver-la-page-d-inscription": "find-the-sign-up-page",
  "choisir-ses-creneaux": "choose-your-shifts",
  "s-inscrire": "sign-up",
  "s-inscrire-a-un-cours": "sign-up-for-a-class",
  "ma-page-personnelle": "my-sign-ups",
  "lien-personnel": "your-personal-link",
  "revenir-sur-la-page-d-inscription": "come-back-to-the-sign-up-page",
  "rappels": "reminders",
  "questions-frequentes-benevole": "volunteer-questions",
  "liste-d-attente": "waiting-list",
  "inscriptions-sur-validation": "sign-ups-that-need-approval",
  "age-minimum": "minimum-age",
  "navigateurs-compatibles": "supported-browsers",
  "creer-son-premier-evenement": "create-your-first-event",
  "creer-son-espace": "create-your-space",
  "se-connecter": "sign-in",
  "premiers-pas": "first-steps",
  "creer-un-evenement": "create-an-event",
  "configurer-les-creneaux": "set-up-the-shifts",
  "publier-un-evenement": "publish-an-event",
  "partager-le-lien": "share-the-event-link",
  "suivre-les-inscriptions": "follow-sign-ups",
  "presences-le-jour-j": "attendance-on-the-day",
  "programme-des-spectacles": "show-programme",
  "rechercher": "search",
  "horaires-et-nuit": "times-and-night-shifts",
  "journal-d-activite-de-l-organisation": "organisation-activity-log",
  "aide-et-retours": "help-and-feedback",
  "dupliquer-un-evenement": "duplicate-an-event",
  "questions-frequentes-organisateurs": "organiser-questions",
  "creer-une-serie-de-creneaux": "create-a-series-of-shifts",
  "archiver-ou-supprimer-un-evenement": "archive-or-delete-an-event",
  "journal-de-l-evenement": "event-log",
  "ouvrir-et-fermer-les-inscriptions": "open-and-close-sign-ups",
  "pages-personnalisees": "custom-pages",
  "equipe-d-organisation": "organising-team",
  "tableau-de-bord": "dashboard",
  "pointer-les-presences-a-l-accueil": "record-attendance-at-the-front-desk",
  "jalons": "event-milestones",
  "modifier-vite-depuis-le-planning": "quick-changes-from-the-schedule",
  "organiser-des-cours-ou-des-ateliers": "run-classes-or-workshops",
  "convention-des-benevoles": "volunteer-agreement",
  "acces-accueil-jour-j": "front-desk-access",
  "doublons-et-fusion": "duplicates-and-merging",
  "responsables-de-secteur": "sector-leaders",
  "inviter-des-membres": "invite-members",
  "effacer-ou-supprimer-un-membre": "erase-or-delete-a-member",
  "presences-et-taches": "attendance-and-tasks",
  "parametres-et-suivi-des-emails": "email-settings-and-tracking",
  "permanences-recurrentes": "repeating-shifts",
  "assistants-ia": "ai-assistants",
  "ecrire-aux-benevoles": "write-to-volunteers",
  "personnaliser-l-organisation": "customise-your-organisation",
  "questions-aux-benevoles": "questions-for-volunteers",
  "rapports-badges-et-resume": "printed-documents-badges-and-summary",
  "ou-manque-t-il-du-monde": "where-are-people-needed",
  "gerer-les-membres": "manage-members",
  "exporter-et-conserver-ses-donnees": "export-and-keep-your-data",
  "gerer-les-postes": "manage-roles",
  "recueillir-les-disponibilites": "collect-availability",
}

/**
 * The sections of those guides that the application links to, French anchor to English one. A test
 * finds the links in the code and checks that both anchors name the same section of the two pages.
 */
export const ENGLISH_GUIDE_SECTIONS: Readonly<Record<string, string>> = {
  "ma-page-personnelle#annuler-un-creneau": "cancel-a-shift",
  "ma-page-personnelle#changer-de-creneau": "change-shifts",
  "ma-page-personnelle#echanger-un-creneau": "swap-a-shift",
  "ma-page-personnelle#indiquer-une-absence": "add-an-absence",
  "ma-page-personnelle#qui-est-inscrit": "who-is-signed-up",
  "lien-personnel#la-page-ce-lien-ne-fonctionne-pas-s-affiche": "the-this-link-does-not-work-page-appears",
  "lien-personnel#je-n-ai-plus-le-lien-vers-mes-inscriptions": "i-no-longer-have-the-link-to-my-sign-ups",
  "rappels#je-ne-veux-pas-oublier-mon-creneau-le-jour-j": "i-don-t-want-to-forget-my-shift-on-the-day",
  "s-inscrire#choisir-ta-visibilite": "choose-your-visibility",
  "liste-d-attente#un-poste-est-complet-mais-j-ai-encore-des-demandes-je-perds-ces-benevoles": "a-role-is-full-but-people-are-still-asking-am-i-losing-these-volunteers",
  "creer-un-evenement#la-page-de-l-evenement": "the-event-s-page",
  "creer-un-evenement#modifier-un-evenement": "edit-an-event",
  "creer-un-evenement#activer-qui-est-inscrit-sur-un-evenement-qui-a-deja-des-inscrits": "turn-on-who-is-signed-up-for-an-event-that-already-has-sign-ups",
  "creer-un-evenement#prevenir-les-benevoles-deja-inscrits": "tell-the-volunteers-already-signed-up",
  "partager-le-lien#qr-code": "qr-code",
  "publier-un-evenement#verification-et-publication": "checking-and-publishing",
  "publier-un-evenement#vue-publique": "public-view",
  "suivre-les-inscriptions#ajouter-quelqu-un-a-la-main": "add-someone-by-hand",
  "gerer-les-membres#enregistrer-l-absence-d-un-membre": "enter-a-member-s-absence",
  "personnaliser-l-organisation#qui-est-inscrit-parametre-par-defaut": "who-is-signed-up-default-setting",
  "ou-manque-t-il-du-monde#chercher-des-benevoles": "find-volunteers",
  "recueillir-les-disponibilites#affecter-selon-les-disponibilites": "assign-by-availability",
  "recueillir-les-disponibilites#preparer-des-affectations-en-brouillon": "prepare-draft-assignments",
  "recueillir-les-disponibilites#generer-une-proposition-d-affectations": "generate-proposed-assignments",
  "gerer-les-membres#attestation-de-benevolat": "volunteering-certificate",
  "doublons-et-fusion#fusionner-deux-fiches-en-double": "merge-two-duplicate-records",
  "doublons-et-fusion#doublons-possibles": "possible-duplicates",
  "gerer-les-membres#bilan-de-l-activite-benevole": "volunteering-report",
  "ecrire-aux-benevoles#modeles-de-messages": "message-templates",
}

const FRENCH_GUIDES: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(ENGLISH_GUIDES).map(([french, english]) => [english, french]))

/** Whether a guide's name is the one of an English file. */
export const isEnglishGuide = (slug: string): boolean => Object.hasOwn(FRENCH_GUIDES, slug)

/** The French name of a guide, whichever of its two names is given. */
export const frenchGuide = (slug: string): string => (isEnglishGuide(slug) ? FRENCH_GUIDES[slug] : slug)

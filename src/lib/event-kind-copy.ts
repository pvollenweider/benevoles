// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ActionRecap } from "./action-recap"
import type { EventKind } from "./event-kind"

/** What the organiser reads about the kind of an event (#2049): the choice, and what changing it does. */

export const EVENT_KIND_TITLE = "Type d'événement"

export const EVENT_KIND_CHOICES: { value: EventKind; label: string; hint: string }[] = [
  { value: "benevolat", label: "Bénévolat", hint: "Des personnes viennent aider : une fête, une buvette, une permanence." },
  { value: "activite", label: "Activité", hint: "Des personnes viennent participer : un cours, un atelier, une sortie. Les textes automatiques ne parlent pas de bénévoles." },
]

export const eventKindLabel = (kind: EventKind): string => EVENT_KIND_CHOICES.find((c) => c.value === kind)!.label

const NOBODY_WRITTEN = "Les inscriptions restent, et personne ne reçoit d'email."
const LOGGED = "L'action est journalisée : vous la retrouverez dans le journal de l'événement."

/** What the change to `next` does, said before it is made. */
export function eventKindRecap(next: EventKind): ActionRecap {
  if (next === "activite") {
    return {
      title: "Passer cet événement en « Activité » ?",
      lead: "La page d'inscription, « Mes inscriptions » et les emails ne parleront plus de bénévoles ni de missions, et les heures ne compteront plus comme du bénévolat.",
      groups: [{
        heading: "Masqué, avec vos réglages conservés",
        items: [
          "la convention des bénévoles",
          "« Je peux dépanner » et les appels aux remplaçants",
          "les tâches et les mots entre équipes",
          "les limites de pauses et de charge",
          "« Hors bénévolat »",
        ],
      }],
      lines: [
        "Les heures sortent des attestations et du rapport d'activité, y compris celles déjà passées.",
        NOBODY_WRITTEN,
        "Les textes que vous avez écrits ne changent pas : relisez-les.",
        "Vous pourrez revenir à « Bénévolat » : ce qui est masqué reviendra.",
        LOGGED,
      ],
      confirmLabel: "Passer en « Activité »",
      cancelLabel: "Garder « Bénévolat »",
      danger: false,
    }
  }
  return {
    title: "Passer cet événement en « Bénévolat » ?",
    lead: "La page d'inscription, « Mes inscriptions » et les emails parleront de bénévoles et de missions, et les heures compteront comme du bénévolat, y compris celles déjà passées.",
    lines: [
      "Les fonctions réservées au bénévolat reviennent, avec vos réglages d'avant.",
      "Si vous demandez une convention, seules les prochaines inscriptions l'accepteront.",
      NOBODY_WRITTEN,
      LOGGED,
    ],
    confirmLabel: "Passer en « Bénévolat »",
    cancelLabel: "Garder « Activité »",
    danger: false,
  }
}

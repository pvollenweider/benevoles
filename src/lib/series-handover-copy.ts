// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { absenceDay } from "./volunteer-absence-copy"
import type { PageSeries } from "./registration-series-copy"

/** Texts of the handover block on the personal page (#1923, lot 5d), addressed to the holder (tu). */
export const HANDOVER_FORM = {
  title: "Passer la série à quelqu'un d'autre",
  intro: "La personne reçoit un email avec un lien pour accepter. Tant qu'elle n'a pas accepté, la série reste à toi. Sans réponse, la proposition expire au bout de 7 jours.",
  label: "Adresse email de la personne",
  hint: "Elle doit pouvoir lire les emails de cette adresse.",
  send: "Envoyer la proposition",
  cancel: "Annuler",
  sending: "Envoi en cours…",
  empty: "Indique l'adresse email de la personne.",
  failed: "La proposition n'a pas pu être envoyée. Réessaie.",
  offline: "Connexion impossible. Vérifie ta connexion et réessaie.",
  withdrawn: "Proposition retirée.",
} as const

type Pending = NonNullable<PageSeries["handover"]>

/** « Proposée à sofia@…, en attente de sa réponse jusqu'au lundi 8 mars. » */
/** `today` only decides whether the year is written. */
export function handoverPendingText(p: Pending, today: string): string {
  return p.status === "approval"
    ? `${p.recipientEmail} a accepté de reprendre la série ; la passation doit encore être validée. D'ici là, les dates restent à toi.`
    : `Proposée à ${p.recipientEmail}, en attente de sa réponse jusqu'au ${absenceDay(p.expiresDay, today)}. D'ici là, les dates restent à toi.`
}

/** Said once, right after the send: whether the email really left for the outbox. */
export function handoverSentText(emailQueued: boolean): string {
  return emailQueued
    ? "Proposition envoyée."
    : "La proposition est enregistrée, mais l'email n'a pas pu partir. Retire-la et réessaie plus tard."
}

/** The withdraw button: its name carries the person, the visible text first (WCAG 2.5.3). */
export function handoverWithdrawLabel(email: string): string {
  return `Retirer la proposition à ${email}`
}

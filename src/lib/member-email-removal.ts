// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Modifier le membre » corrects an address but never removes it (#1587). Removing one would need
 * its own rules (links already sent, pending sends, how the member gets a new link), so both the
 * form and PATCH /api/admin/members/[id] refuse an emptied address on a member who has one. A member
 * who already has no address stays editable.
 */
export const EMAIL_REMOVAL_REFUSED =
  "Vous pouvez corriger cette adresse email, mais pas la supprimer ici. Renseignez une adresse pour enregistrer."

/** True when a saved address would be emptied. Pure. */
export function emailRemovalRefused(saved: string | null | undefined, typed: string | null | undefined): boolean {
  return Boolean(saved?.trim()) && !typed?.trim()
}

/**
 * The form's error after a refused save. Short on purpose: the field already carries
 * EMAIL_REMOVAL_REFUSED as its hint, and both are read with the field when the focus returns to it.
 */
export const EMAIL_REMOVAL_ERROR = "Enregistrement impossible : l'adresse email ne peut pas rester vide."

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The words of a place held outside volunteering (#1929): employee, intern, civic service. The
 * marker is on the registration, never on the member, since one person can hold both kinds of
 * place. Owner's wording (2026-12-22), shared by every surface. Pure.
 */
import { pluralSuffix } from "./plural"

export const OUTSIDE_VOLUNTEERING_LABEL = "Hors bénévolat"

/** Always printed on the certificate, whether or not such a shift exists: a sentence shown only
 * when needed would tell any reader that the person also held a paid place. */
export const OUTSIDE_VOLUNTEERING_CERTIFICATE_NOTE = "Les créneaux tenus hors bénévolat (emploi, stage, service civique) ne figurent pas sur cette attestation."

/** Said to the person on their own pages, « tu » like the rest of them. */
export const OUTSIDE_VOLUNTEERING_PERSON_NOTE = "Hors bénévolat : ces heures ne figurent pas sur ton attestation de bénévolat."

/** The sentence after the bulk action. `changed`: rows the server changed, out of `requested`. */
export function outsideVolunteeringMessage(outside: boolean, requested: number, changed: number): string {
  const left = Math.max(0, requested - changed)
  if (changed === 0) {
    return left > 1
      ? "Rien n'a changé : ces inscriptions ont été modifiées entre-temps. Rechargez la page pour voir leur état actuel."
      : "Rien n'a changé : cette inscription a été modifiée entre-temps. Rechargez la page pour voir son état actuel."
  }
  const s = pluralSuffix(changed)
  const done = outside ? `${changed} inscription${s} marquée${s} hors bénévolat.` : `${changed} inscription${s} comptée${s} comme bénévolat.`
  if (left === 0) return done
  const l = pluralSuffix(left)
  return `${done} ${left} autre${l} inscription${l} non modifiée${l}. Rechargez la page pour voir ${left > 1 ? "leur" : "son"} état actuel.`
}

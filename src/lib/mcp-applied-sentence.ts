// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Apart from mcp-change-review.ts, which reads the question's schema: the review page's client component only needs this sentence.
import { plural } from "./plural"

/** After applying: « Changements appliqués : 3 créneaux ajoutés, 2 modifiés. 3 emails envoyés. » */
export function appliedSentence(r: { eventCreated?: boolean; created: number; edited: number; sectors: number; questions?: number; notified: number }): string {
  const parts = [
    r.created ? plural(r.created, "créneau ajouté", "créneaux ajoutés") : null,
    r.edited ? plural(r.edited, "créneau modifié", "créneaux modifiés") : null,
    r.sectors ? (r.eventCreated ? plural(r.sectors, "secteur créé", "secteurs créés") : plural(r.sectors, "secteur créé ou renommé", "secteurs créés ou renommés")) : null,
    r.questions ? plural(r.questions, "question d'inscription ajoutée", "questions d'inscription ajoutées") : null,
  ].filter((x): x is string => x !== null)
  const mails = r.notified ? ` ${plural(r.notified, "email part", "emails partent")} vers les personnes dont l'horaire change.` : ""
  if (r.eventCreated) return `Événement créé en brouillon${parts.length ? ` : ${parts.join(", ")}` : ""}. Il n'est pas publié : relisez-le, puis publiez-le quand il est prêt.`
  return `Changements appliqués : ${parts.join(", ") || "rien à changer"}.${mails}`
}

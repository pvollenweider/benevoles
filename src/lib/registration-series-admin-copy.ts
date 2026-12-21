// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { seriesRhythm, seriesUntil, type PreviewCounts, type SeriesPattern, seriesLaterText } from "@/lib/registration-series-copy"

/**
 * The words of the « Séries » section of the registrations page (#1921), for the organiser: the
 * third person where the volunteer's page says « tu ». Pure, shared by the section and its tests.
 */

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

type Slot = { person: string; pattern: SeriesPattern; roleName: string; startTime: string; endTime: string }

/** « Claire Martin, chaque mardi, Caisse 17:00–20:00, jusqu'au 30 juin, 8 dates à venir »: read as one sentence. */
export function adminSeriesLine(s: Slot & { untilDay: string; ahead: number }): string {
  return `${s.person}, ${seriesRhythm(s.pattern)}, ${s.roleName} ${s.startTime}–${s.endTime}, jusqu'au ${seriesUntil(s.untilDay)}, ${plural(s.ahead, "date à venir", "dates à venir")}`
}

/** « Karim Benali, chaque samedi, Accueil 09:00–12:00, à partir du 3 janvier ». */
export function adminOfferLine(o: Slot & { firstDay: string }): string {
  return `${o.person}, ${seriesRhythm(o.pattern)}, ${o.roleName} ${o.startTime}–${o.endTime}, à partir du ${seriesUntil(o.firstDay)}`
}

/** What tells two identical buttons apart for a screen reader: « de Claire Martin, chaque mardi, Caisse ». */
export function adminSlotHint(s: Slot): string {
  return ` : ${s.person}, ${seriesRhythm(s.pattern)}, ${s.roleName} ${s.startTime}–${s.endTime}`
}

/** The offer's button and the panel's confirm: « Inscrire chaque samedi ». */
export function adminSeriesActionLabel(p: SeriesPattern): string {
  return `Inscrire ${seriesRhythm(p)}`
}

/** The panel's title names the person: several panels are opened in turn. */
export function adminOfferTitle(o: Slot): string {
  return `${adminSeriesActionLabel(o.pattern)} : ${o.person}`
}

/** What the confirmation does, said before it. */
export function adminCommitText(o: Slot, until: string): string {
  return `On inscrit ${o.person} ${seriesRhythm(o.pattern)} de ${o.startTime} à ${o.endTime} (${o.roleName}), jusqu'au ${seriesUntil(until)}. Chaque date passe par les règles habituelles, sans validation à faire. Un email lui liste les dates.`
}

/** The preview, in the third person. */
export function adminPreviewText(c: PreviewCounts): string {
  const later = seriesLaterText(c.laterFrom)
  if (c.total === 0) return ["Aucune date ouverte pour l'instant.", later].filter(Boolean).join(" ")
  const parts = [
    c.free > 0 ? `${c.free} avec une place libre` : null,
    c.waiting > 0 ? `${c.waiting} en liste d'attente` : null,
    c.full > 0 ? `${c.full} ${c.full === 1 ? "complète" : "complètes"}` : null,
    c.mine > 0 ? `${c.mine} où la personne est déjà inscrite` : null,
  ].filter(Boolean)
  return [`${plural(c.total, "date", "dates")} : ${parts.join(", ")}.`, later].filter(Boolean).join(" ")
}

/** Said once the series is in place. */
export function adminCreatedMessage(person: string, p: { registered: number; waiting: number; requested: number; refused: number }, closed: boolean): string {
  if (closed) return `Série en place pour ${person}. Les inscriptions de l'événement sont fermées : ses dates seront ajoutées à leur réouverture.`
  const parts = [
    plural(p.registered, "date ajoutée", "dates ajoutées"),
    p.waiting > 0 ? `${p.waiting} en liste d'attente` : null,
    p.refused > 0 ? `${p.refused} sans place` : null,
  ].filter(Boolean)
  return `Série en place pour ${person} : ${parts.join(", ")}.`
}

/** The stop confirmation: what stops, and what the box would remove. */
export function adminStopText(s: { person: string; ahead: number; removable: number }, removeAhead: boolean): string {
  const base = `Plus aucune date ne sera ajoutée pour ${s.person}.`
  if (s.ahead === 0) return base
  if (!removeAhead) return `${base} ${plural(s.ahead, "date à venir reste", "dates à venir restent")} dans ses créneaux.`
  const kept = s.ahead - s.removable
  return `${base} ${plural(s.removable, "date à venir sera retirée", "dates à venir seront retirées")}${kept > 0 ? `, ${plural(kept, "inscription en liste d'attente ou en demande restera", "inscriptions en liste d'attente ou en demande resteront")}` : ""}.`
}

export function adminRemoveAheadLabel(removable: number): string {
  return `Retirer aussi ${removable === 1 ? "sa date à venir" : `ses ${removable} dates à venir`} (la personne est prévenue par email)`
}

export function adminStopConfirmLabel(removeAhead: boolean, removable: number): string {
  return removeAhead && removable > 0 ? `Arrêter et retirer ${plural(removable, "date", "dates")}` : "Arrêter la série"
}

export function adminStoppedMessage(person: string, r: { removed: number; kept: number }): string {
  if (r.removed > 0) return `Série arrêtée pour ${person} : ${plural(r.removed, "date retirée", "dates retirées")}.`
  return `Série arrêtée pour ${person}.${r.kept > 0 ? ` ${plural(r.kept, "date à venir reste", "dates à venir restent")}.` : ""}`
}

const fullName = (v: { firstName: string; lastName: string }) => `${v.firstName} ${v.lastName}`.trim()

/** Two people of the same name are told apart by their address: two identical lines are two people. */
export function personLabels<T extends { volunteerId: string; volunteer: { firstName: string; lastName: string; email: string | null } }>(rows: T[]): Map<string, string> {
  const byName = new Map<string, Set<string>>()
  for (const r of rows) {
    const n = fullName(r.volunteer)
    byName.set(n, (byName.get(n) ?? new Set()).add(r.volunteerId))
  }
  const out = new Map<string, string>()
  for (const r of rows) {
    const n = fullName(r.volunteer)
    out.set(r.volunteerId, (byName.get(n)!.size > 1 && r.volunteer.email) ? `${n} (${r.volunteer.email})` : n)
  }
  return out
}

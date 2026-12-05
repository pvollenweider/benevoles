// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { NO_SECTOR_LABEL } from "@/lib/sectors"

/** Announced once a role's « Accès » is saved (#470, #1145). */
export function accessAnnouncement(role: string, assignedOnly: boolean, tags: string[], dropped = 0, condition?: { label: string; answers: string[] } | null): string {
  if (assignedOnly) return `Poste « ${role} » : attribué par l'organisation uniquement.`
  if (condition) return `Poste « ${role} » : réservé aux personnes qui répondent ${condition.answers.join(" ou ")} à « ${condition.label} ».`
  if (tags.length === 0) return `Poste « ${role} » : ouvert à tous.`
  return `Poste « ${role} » : réservé aux membres avec l'étiquette ${tags.join(" ou ")}.`
    + (dropped > 0 ? ` ${dropped} étiquette${dropped > 1 ? "s" : ""} ignorée${dropped > 1 ? "s" : ""} (doublons, ou 10 au maximum).` : "")
}

/** Announced once a role's « Cumul » option is saved (#986). */
export function overlapAnnouncement(role: string, overlapAllowed: boolean): string {
  return overlapAllowed
    ? `Poste « ${role} » : cumulable avec un autre créneau.`
    : `Poste « ${role} » : ne se cumule plus avec un autre créneau.`
}

/**
 * Announced once a poste is moved to another sector (#1147): where it went and its place there,
 * so the next Monter / Descendre is predictable. `place` is 0-based, in its new group.
 */
export function sectorAnnouncement(role: string, sectorName: string | null, place?: { index: number; total: number }): string {
  const where = sectorName ? `dans le secteur « ${sectorName} »` : `dans « ${NO_SECTOR_LABEL} », sans secteur`
  const at = !place || place.total <= 1 ? ""
    : place.index === 0 ? `, en première position (1 sur ${place.total})`
    : place.index === place.total - 1 ? `, en dernière position (${place.total} sur ${place.total})`
    : `, en position ${place.index + 1} sur ${place.total}`
  return `Poste « ${role} » déplacé ${where}${at}.`
}

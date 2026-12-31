// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { NO_SECTOR_LABEL } from "@/lib/sectors"

type Texts = ReturnType<typeof useTranslations<"posteSettings">>

/** Announced once a role's « Accès » is saved (#470, #1145). */
export function accessAnnouncement(t: Texts, role: string, assignedOnly: boolean, tags: string[], dropped = 0, condition?: { label: string; answers: string[] } | null): string {
  if (assignedOnly) return t("said.assigned", { role })
  if (condition) return t("said.answers", { role, answers: condition.answers.join(t("said.or")), question: condition.label })
  if (tags.length === 0) return t("said.all", { role })
  const reserved = t("said.tags", { role, tags: tags.join(t("said.or")) })
  return dropped > 0 ? `${reserved} ${t("said.dropped", { count: dropped })}` : reserved
}

/** Announced once a role's « Cumul » option is saved (#986). */
export function overlapAnnouncement(t: Texts, role: string, overlapAllowed: boolean): string {
  return t(overlapAllowed ? "said.overlapOn" : "said.overlapOff", { role })
}

/**
 * Announced once a poste is moved to another sector (#1147): where it went and its place there,
 * so the next Monter / Descendre is predictable. `place` is 0-based, in its new group.
 */
export function sectorAnnouncement(t: Texts, role: string, sectorName: string | null, place?: { index: number; total: number }): string {
  const at = !place || place.total <= 1 ? "plain" : place.index === 0 ? "first" : place.index === place.total - 1 ? "last" : "middle"
  const values = { role, position: (place?.index ?? 0) + 1, total: place?.total ?? 1 }
  return sectorName ? t(`said.sector.${at}`, { ...values, sector: sectorName }) : t(`said.noSector.${at}`, { ...values, none: NO_SECTOR_LABEL })
}

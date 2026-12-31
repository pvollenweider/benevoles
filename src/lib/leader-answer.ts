// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"

const page = frenchAnswers("leaderPage")

/**
 * The heading of the leader's page (owner decision 2026-10-26): « Responsable · Bar » in an event
 * without sectors, « Responsable de poste · Bar » or « Responsable de secteur · Parking » with them.
 */
export function leaderPageHeading(scopeName: string, kind: "poste" | "sector", sectorsAdopted: boolean): string {
  if (!sectorsAdopted) return page("heading", { role: scopeName })
  return page(kind === "sector" ? "headingSector" : "headingPoste", { name: scopeName })
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Keyboard reorder of the pages in « Pages personnalisées » (#605, the #554 pattern): the move and
// its announcements. `moveRole` is generic over strings, so page ids reorder with it unchanged.

export { moveRole as movePageId } from "@/lib/role-order"
export type { MoveDirection } from "@/lib/role-order"
import type { MoveDirection } from "@/lib/role-order"
import type { useTranslations } from "next-intl"

type Texts = ReturnType<typeof useTranslations<"infoPages">>

/** « Page « FAQ » déplacée en position 2 sur 4. »; `index` is 0-based. Feminine agreement (« page »). */
export function pageMoveMessage(t: Texts, title: string, index: number, total: number): string {
  const at = index === 0 ? "first" : index === total - 1 ? "last" : "middle"
  return t(`move.moved.${at}`, { title, position: index + 1, count: total })
}

/** Said when a move would go past an end: nothing changes. */
export function pageMoveBoundaryMessage(t: Texts, title: string, dir: MoveDirection): string {
  return t(`move.boundary.${dir}`, { title })
}

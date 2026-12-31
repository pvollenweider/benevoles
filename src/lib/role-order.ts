// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Keyboard reorder of the roles in « Gérer les postes » (#554): the move and its announcement.
// The announcement names the role as its row shows it (`roleName`), never a shift's label.

import type { useTranslations } from "next-intl"

type Texts = ReturnType<typeof useTranslations<"posteSettings">>

export type MoveDirection = "up" | "down"

/** Moves `role` one step; null when it is absent or already at that end. Never mutates `roles`. */
export function moveRole(roles: readonly string[], role: string, dir: MoveDirection): { roles: string[]; index: number } | null {
  const from = roles.indexOf(role)
  if (from === -1) return null
  const to = dir === "up" ? from - 1 : from + 1
  if (to < 0 || to >= roles.length) return null
  const next = [...roles]
  next[from] = next[to]
  next[to] = role
  return { roles: next, index: to }
}

/** « Bar déplacé en position 2 sur 5. »; `index` is 0-based. */
export function roleMoveMessage(t: Texts, role: string, index: number, total: number): string {
  const at = index === 0 ? "first" : index === total - 1 ? "last" : "middle"
  return t(`order.moved.${at}`, { role, position: index + 1, count: total })
}

/** Said when a move would go past an end: nothing changes. */
export function roleMoveBoundaryMessage(t: Texts, role: string, dir: MoveDirection): string {
  return t(`order.boundary.${dir}`, { role })
}

/**
 * Keyboard reorder in « Gérer les postes » grouped by sector: `role` moves one step inside its own
 * group, never into the next sector (its sector is changed with « Secteur », not by moving). The
 * returned `roles` is the grouped order, the one the grouped views draw and « Enregistrer l'ordre »
 * saves; `index` and `total` are the poste's place in its group, for the announcement.
 */
export function moveRoleInGroup(groups: readonly { roles: readonly string[] }[], role: string, dir: MoveDirection): { roles: string[]; index: number; total: number } | null {
  const group = groups.find((g) => g.roles.includes(role))
  if (!group) return null
  const moved = moveRole(group.roles, role, dir)
  if (!moved) return null
  return {
    roles: groups.flatMap((g) => (g === group ? moved.roles : [...g.roles])),
    index: moved.index,
    total: moved.roles.length,
  }
}

/**
 * Whether the poste order being edited in « Gérer les postes » differs from the saved one, so that
 * closing the panel asks first. Compared on the postes both lists hold: a poste created or deleted
 * while the panel is open is no change of order.
 */
export function roleOrderUnsaved(current: readonly string[], saved: readonly string[]): boolean {
  const inSaved = new Set(saved)
  const inCurrent = new Set(current)
  const a = current.filter((r) => inSaved.has(r))
  const b = saved.filter((r) => inCurrent.has(r))
  return a.some((r, i) => r !== b[i])
}

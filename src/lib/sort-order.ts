// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Explicit comparators for `Array.prototype.sort`.
 *
 * `compareCodeUnits` is the order `sort()` uses on strings with no argument (UTF-16 code units),
 * written out so the intent is visible: ids, ISO dates (`YYYY-MM-DD`), keys and hashes sorted for
 * a stable, locale-independent order. Lock acquisition relies on it: every caller that locks rows
 * in id order must use the same order, whatever the server's locale. Text shown to people sorts
 * with `localeCompare(…, "fr")` instead.
 */
export function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

/** Ascending numeric order. `sort()` with no argument compares numbers as text (10 before 9). */
export function compareNumbers(a: number, b: number): number {
  return a - b
}

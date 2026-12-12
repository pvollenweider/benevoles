// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The stored calendar day ("YYYY-MM-DD") of a date. Days are stored at midnight UTC, as entered,
 * so a `Date` is read in UTC; a string ("2031-07-11" or "2031-07-11T00:00:00.000Z") keeps its
 * first ten characters and is never parsed. No import here: client components use it.
 */
export function isoDay(date: Date | string): string {
  return typeof date === "string" ? date.slice(0, 10) : date.toISOString().slice(0, 10)
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

export function pluralSuffix(count: number): string {
  return count > 1 ? "s" : ""
}

/** « 0 place », « 1 place », « 3 places »: the count with its noun, singular below two as French asks. */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`
}

/** « 1 créneau », « 3 créneaux », « 2 places »: the count with a regular noun, « -eau » taking an « x ». */
export function pluralNoun(n: number, word: string): string {
  return `${n} ${n > 1 ? (word.endsWith("eau") ? `${word}x` : `${word}s`) : word}`
}

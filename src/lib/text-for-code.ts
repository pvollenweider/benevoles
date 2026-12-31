// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** What this needs of a view's texts, whichever the view. */
type AnyTexts = { has(key: never): boolean; raw(key: never): unknown }

/**
 * The text a view gives to a code read from the database (« shift.created », « waiting »), or
 * undefined when it has none: a code can be older or newer than the catalogue, and the caller
 * then shows it as it is. The text is returned unformatted: only for one without a variable.
 */
export function textForCode(t: AnyTexts, group: string, code: string): string | undefined {
  const key = `${group}.${code}` as never
  if (!t.has(key)) return undefined
  const text = t.raw(key)
  return typeof text === "string" ? text : undefined
}

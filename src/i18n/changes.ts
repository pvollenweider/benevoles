// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** The texts of an « Activité » (#2049) hold only what differs from the usual ones. */
export type Changes<T> = { [K in keyof T]?: T[K] extends string ? string : Changes<T[K]> }

/** The catalogue with a few texts replaced; everything else is the very same text. */
export function withChanges<T extends object>(texts: T, changes: Changes<T>): T {
  const changed = Object.entries(changes).map(([key, change]) => {
    const text = texts[key as keyof T]
    return [key, typeof text === "string" ? change : withChanges(text as object, change as object)]
  })
  return { ...texts, ...Object.fromEntries(changed) }
}

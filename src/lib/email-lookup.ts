// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Case-insensitive lookup of one email address (#1780). Prisma compiles `{ equals, mode:
 * "insensitive" }` to `ILIKE` on PostgreSQL, where `_` and `%` are wildcards: `marie_dupont@…`
 * found `marie.dupont@…`. The value is escaped so the comparison is exact, case aside (addresses
 * stored before normalisation may still have capitals). No Prisma import: usable anywhere.
 */

/** `value` with the LIKE metacharacters (`\`, `%`, `_`) escaped by a backslash, PostgreSQL's default escape. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/** Prisma filter matching exactly this address, whatever its case. */
export function emailEqualsInsensitive(email: string): { equals: string; mode: "insensitive" } {
  return { equals: escapeLikePattern(email.trim()), mode: "insensitive" }
}

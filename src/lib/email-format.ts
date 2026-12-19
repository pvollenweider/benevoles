// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The quick shape check of an email address used by the forms and the server: no whitespace,
 * one `@`, something before it, and a dot inside the part after it (`nom@exemple.org`).
 *
 * Same answers as `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`, in linear time: that pattern backtracks on a
 * long domain without a dot (`a@aaaa…`). Not a full RFC 5322 check; delivery is the real proof.
 * Pure: no Prisma, no env, safe in client components.
 */
export function looksLikeEmail(text: string): boolean {
  if (/\s/.test(text)) return false
  const at = text.indexOf("@")
  if (at <= 0 || text.indexOf("@", at + 1) !== -1) return false
  const domain = text.slice(at + 1)
  // A dot with at least one character on each side.
  return domain.slice(1, -1).includes(".")
}

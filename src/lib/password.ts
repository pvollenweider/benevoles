// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * bcrypt only uses the first 72 bytes of a password (#359): beyond that, two passwords sharing
 * their first 72 bytes would be equivalent. Counted in UTF-8 bytes, so accented letters count
 * double. Applies when a password is set; login keeps accepting longer existing passwords
 * (MAX_LOGIN_PASSWORD_LENGTH) so nobody who set one before this rule is locked out.
 */
export const MAX_PASSWORD_BYTES = 72
export const passwordBytes = (p: string) => new TextEncoder().encode(p).length

/** Sanity bound on what the login form accepts before bcrypt (not a policy). */
export const MAX_LOGIN_PASSWORD_LENGTH = 1024

/** The words of a rule are `rules.<id>` of messages/fr/account/password-rules.json. */
export const PASSWORD_RULES = [
  { id: "length",    test: (p: string) => p.length >= 10 },
  { id: "upper",     test: (p: string) => /[A-Z]/.test(p) },
  { id: "lower",     test: (p: string) => /[a-z]/.test(p) },
  { id: "digit",     test: (p: string) => /[0-9]/.test(p) },
  { id: "special",   test: (p: string) => /[^A-Za-z0-9]/.test(p) },
  { id: "maxBytes",  test: (p: string) => passwordBytes(p) <= MAX_PASSWORD_BYTES },
] as const

export type PasswordRuleId = (typeof PASSWORD_RULES)[number]["id"]

/** The rules a password breaks, in order. */
export function brokenPasswordRules(password: string): PasswordRuleId[] {
  return PASSWORD_RULES.filter((r) => !r.test(password)).map((r) => r.id)
}

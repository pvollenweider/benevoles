// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Whether English is published (#1981), on the public site and in the application, kept in memory:
 * the proxy decides before anything is read from the database. Loaded with the languages of the associations
 * (src/lib/offered-languages-data.ts). Closed until the operator opens it, and when it cannot be
 * read: a page in English then answers 404, except to the operator, who can read it beforehand.
 */
const holder = globalThis as { __englishSite?: boolean }

export const englishSiteOpen = (): boolean => holder.__englishSite ?? false
export function keepEnglishSite(open: boolean): void {
  holder.__englishSite = open
}

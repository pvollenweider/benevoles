// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { ENGLISH } from "./locales"

/**
 * The languages the operator has published besides French (#1981), kept in memory: the proxy decides
 * before anything is read from the database. Loaded with the languages of the associations
 * (src/lib/offered-languages-data.ts). None until the operator publishes one, and when they cannot be
 * read: a page of the site in English then answers 404, except to the operator, who can read it beforehand.
 */
const holder = globalThis as { __publishedLanguages?: readonly string[] }

export const isPublished = (language: string): boolean => holder.__publishedLanguages?.includes(language) ?? false
export function keepPublishedLanguages(languages: readonly string[]): void {
  holder.__publishedLanguages = languages
}

/** English is also the language of the public site (/en) and of the help, for every language but French. */
export const englishSiteOpen = (): boolean => isPublished(ENGLISH)

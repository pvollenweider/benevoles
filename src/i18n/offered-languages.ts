// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE, OFFERED_LANGUAGES } from "./locales"
import { isPublished } from "./published-languages"

/**
 * The languages of each association, kept in memory. The proxy chooses the language of a page before
 * anything is read from the database, so it looks them up here; the server fills the list when it
 * starts and refreshes it in the background (src/lib/offered-languages-data.ts).
 *
 * Once the operator has published a language, every association has it, with nothing to switch on.
 * Before that, only those that took it beforehand: English, while it was in beta.
 */
export type OrganisationLanguages = { id: string; slug: string; languages: string[]; defaultLanguage?: string | null; /** The events with a fixed language. */ events?: { slug: string; language: string | null }[] }
type Held = { rows: readonly OrganisationLanguages[]; refresh?: () => void }

/** The languages besides French, given those an association took beforehand. */
export const publishedLanguages = (own: readonly string[]): readonly string[] => OFFERED_LANGUAGES.filter((l) => isPublished(l) || own.includes(l))

const holder = globalThis as { __offeredLanguages?: Held }
const held = (): Held => (holder.__offeredLanguages ??= { rows: [] })

export function keepOfferedLanguages(rows: readonly OrganisationLanguages[]): void {
  held().rows = rows
}

/** `refresh` is called at each look-up and decides itself whether the list is old enough. */
export function onLanguageLookup(refresh: () => void): void {
  held().refresh = refresh
}

/** The languages that at least one association has: for a page where nobody is signed in yet. */
export function languagesOfferedSomewhere(): readonly string[] {
  const list = held()
  list.refresh?.()
  return publishedLanguages([...new Set(list.rows.flatMap((r) => r.languages))])
}

/** What is known of an association; undefined when it is not in the list (closed, or created a moment ago). */
export function associationLanguages(of: { id: string } | { slug: string | null }): OrganisationLanguages | undefined {
  const list = held()
  list.refresh?.()
  return list.rows.find((r) => ("id" in of ? r.id === of.id : r.slug === of.slug))
}

export const offeredLanguages = (of: { id: string } | { slug: string | null }): readonly string[] => publishedLanguages(associationLanguages(of)?.languages ?? [])

/** The language an association's pages open in when nobody chose one: its default, else French. */
export function defaultLanguageOf(association: Pick<OrganisationLanguages, "languages" | "defaultLanguage"> | undefined): string {
  const own = association?.defaultLanguage
  return own && publishedLanguages(association.languages).includes(own) ? own : DEFAULT_LOCALE
}

/** The language of the event a page or its API is about: `/fete`, `/fete/acces`, `/api/public/fete`; null when it has none of its own. */
export const eventLanguage = (association: OrganisationLanguages | undefined, pathname: string): string | null => {
  const slug = pathname.replace(/^\/api\/public(?=\/)/, "").split("/")[1]
  return association?.events?.find((e) => e.slug === slug)?.language ?? null
}

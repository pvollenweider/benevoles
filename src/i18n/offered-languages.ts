// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The languages each association offers, kept in memory. The proxy chooses the language of a page
 * before anything is read from the database, so it looks them up here; the server fills the list when
 * it starts and refreshes it in the background (src/lib/offered-languages-data.ts). An association
 * that is not in the list has its pages in French, which is also what happens if the list is missing.
 */
export type OrganisationLanguages = { id: string; slug: string; languages: string[]; defaultLanguage?: string | null; /** The events with a fixed language. */ events?: { slug: string; language: string | null }[] }
type Held = { rows: readonly OrganisationLanguages[]; refresh?: () => void }

const holder = globalThis as { __offeredLanguages?: Held }
const held = (): Held => (holder.__offeredLanguages ??= { rows: [] })

export function keepOfferedLanguages(rows: readonly OrganisationLanguages[]): void {
  held().rows = rows
}

/** `refresh` is called at each look-up and decides itself whether the list is old enough. */
export function onLanguageLookup(refresh: () => void): void {
  held().refresh = refresh
}

/** The languages that at least one association offers: for a page where nobody is signed in yet. */
export function languagesOfferedSomewhere(): readonly string[] {
  const list = held()
  list.refresh?.()
  return [...new Set(list.rows.flatMap((r) => r.languages))]
}

/** What an association offers, or undefined when it has its pages in French only. Few rows: a beta option. */
export function associationLanguages(of: { id: string } | { slug: string | null }): OrganisationLanguages | undefined {
  const list = held()
  list.refresh?.()
  return list.rows.find((r) => ("id" in of ? r.id === of.id : r.slug === of.slug))
}

export const offeredLanguages = (of: { id: string } | { slug: string | null }): readonly string[] => associationLanguages(of)?.languages ?? []

/** The fixed language of the event a page or its API is about: `/fete`, `/fete/acces`, `/api/public/fete`. */
export const eventLanguage = (association: OrganisationLanguages | undefined, pathname: string): string | null => {
  const slug = pathname.replace(/^\/api\/public(?=\/)/, "").split("/")[1]
  return association?.events?.find((e) => e.slug === slug)?.language ?? null
}

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The languages each association offers, kept in memory. The proxy chooses the language of a page
 * before anything is read from the database, so it looks them up here; the server fills the list when
 * it starts and refreshes it in the background (src/lib/offered-languages-data.ts). An association
 * that is not in the list has its pages in French, which is also what happens if the list is missing.
 */
export type OrganisationLanguages = { id: string; slug: string; languages: string[] }
type Held = { bySlug: Map<string, string[]>; byId: Map<string, string[]>; refresh?: () => void }

const holder = globalThis as { __offeredLanguages?: Held }
const held = (): Held => (holder.__offeredLanguages ??= { bySlug: new Map(), byId: new Map() })

export function keepOfferedLanguages(rows: readonly OrganisationLanguages[]): void {
  const list = held()
  list.bySlug = new Map(rows.map((r) => [r.slug, r.languages]))
  list.byId = new Map(rows.map((r) => [r.id, r.languages]))
}

/** `refresh` is called at each look-up and decides itself whether the list is old enough. */
export function onLanguageLookup(refresh: () => void): void {
  held().refresh = refresh
}

/** The languages that at least one association offers: for a page where nobody is signed in yet. */
export function languagesOfferedSomewhere(): readonly string[] {
  const list = held()
  list.refresh?.()
  return [...new Set([...list.byId.values()].flat())]
}

export function offeredLanguages(of: { id: string } | { slug: string | null }): readonly string[] {
  const list = held()
  list.refresh?.()
  if ("id" in of) return list.byId.get(of.id) ?? []
  return (of.slug && list.bySlug.get(of.slug)) || []
}

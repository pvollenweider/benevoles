// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { slugifyHeading as slug } from "@/lib/heading-anchors"
import { SITE_CONTAINER_CLASS } from "@/components/public/site-container"
import { EMPTY_CATALOGUE_FILTER, featureCount, filterCatalogue, matchesRow, normalizeSearch, type CatalogueFacet, type CatalogueFilter, type CatalogueView, type CatalogueViewRow } from "@/lib/feature-catalogue-view"
import type { CatalogueStatus } from "@/lib/feature-catalogue"

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"
const link = `rounded text-blue-700 underline underline-offset-2 hover:decoration-2 dark:text-blue-300 ${focusRing}`
const field = `min-h-11 w-full rounded-lg border-2 bg-white px-3 py-2 text-base text-gray-900 dark:bg-gray-900 dark:text-gray-100 forced-colors:border-[CanvasText] ${focusRing}`
const idle = "border-gray-500 dark:border-gray-400"
// A field that filters is told apart by its border and its tint, and by the removable label under the bar.
const active = "border-blue-700 bg-blue-50 dark:border-blue-300 dark:bg-blue-950"

// The site's status pairs (DESIGN.md, « La Règle des Paires de Statut »): the word carries the meaning, the colour repeats it.
const STATUS_CLASS: Record<CatalogueStatus, string> = {
  Disponible: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  Option: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  Bêta: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-200",
}
// « Nouveau » has its own pair, apart from the status pairs it sits next to (DESIGN.md).
const NEW_CLASS = "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-200"

const FACETS: readonly { key: CatalogueFacet; label: string; all: string }[] = [
  { key: "type", label: "Type de fonction", all: "Tous les types" },
  { key: "role", label: "Pour qui", all: "Tous les publics" },
  { key: "status", label: "Statut", all: "Tous les statuts" },
]

function Rows({ rows, query, fromGuides, labelledBy }: { rows: readonly CatalogueViewRow[]; query: string; fromGuides: (row: CatalogueViewRow) => boolean; labelledBy: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800 forced-colors:border-[CanvasText]">
      <table aria-labelledby={labelledBy} className="w-full border-collapse text-left text-[15px]">
        <thead className="max-lg:sr-only">
          <tr className="border-b border-gray-200 bg-gray-50 text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">
            <th scope="col" className="px-4 py-2.5 font-semibold">Fonctionnalité</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Ce que ça fait</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Type</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Pour qui</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Statut</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
          {rows.map((row) => (
            <tr key={row.name} className="align-top max-lg:grid max-lg:grid-cols-[1fr_auto] max-lg:gap-x-3 max-lg:gap-y-1 max-lg:px-4 max-lg:py-3">
              <th scope="row" className="font-semibold lg:w-[26%] lg:px-4 lg:py-3">
                <a href={row.href} className={`lg:scroll-mt-60 ${link}`}>{row.name}</a>
                {row.isNew && <span className={`ml-2 inline-block whitespace-nowrap rounded-full px-2 py-0.5 align-middle text-xs font-medium forced-colors:border forced-colors:border-[CanvasText] ${NEW_CLASS}`}><span className="sr-only">, </span>Nouveau</span>}
              </th>
              <td className="text-gray-800 dark:text-gray-200 max-lg:col-span-2 max-lg:row-start-2 lg:px-4 lg:py-3">
                {row.description}
                {fromGuides(row) && <span className="mt-1 block text-sm text-gray-700 dark:text-gray-300">«&nbsp;{query}&nbsp;» figure dans sa fiche.</span>}
              </td>
              <td className="text-sm text-gray-700 dark:text-gray-300 max-lg:col-span-2 lg:w-[14%] lg:px-4 lg:py-3">
                <span className="lg:hidden">Type&nbsp;: </span>{row.type}
              </td>
              <td className="text-sm text-gray-700 dark:text-gray-300 max-lg:col-span-2 lg:w-[15%] lg:px-4 lg:py-3">
                <span className="lg:hidden">Pour qui&nbsp;: </span>{row.role}
              </td>
              <td className="max-lg:col-start-2 max-lg:row-start-1 max-lg:text-right lg:w-[8.5rem] lg:px-4 lg:py-3">
                <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium forced-colors:border forced-colors:border-[CanvasText] ${STATUS_CLASS[row.status]}`}>{row.status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * The body of /fonctionnalites/toutes: a bar of four fields (a word, the type, the audience, the
 * status), the sentence that says what is shown and how to go back, the sections as a side list
 * from lg (a list to jump to below), then one table per theme. Without JavaScript the whole list is
 * there, rendered by the server, and the fields do nothing.
 */
export default function CatalogueExplorer({ view }: { view: CatalogueView }) {
  const [filter, setFilter] = useState<CatalogueFilter>(EMPTY_CATALOGUE_FILTER)
  const [withGuides, setWithGuides] = useState(false)
  const uid = useId()
  const queryRef = useRef<HTMLInputElement>(null)
  const result = useMemo(() => filterCatalogue(view, filter, withGuides), [view, filter, withGuides])
  const query = filter.query.trim()
  const filtered = !!query || filter.onlyNew || FACETS.some((f) => filter[f.key])
  const hasNew = useMemo(() => view.rows.some((r) => r.isNew), [view])
  const values = useMemo(() => Object.fromEntries(FACETS.map((f) => [f.key, [...new Set(view.rows.map((r) => r[f.key] as string))].sort((a, b) => a.localeCompare(b, "fr"))])) as Record<CatalogueFacet, string[]>, [view])
  const sections = view.sections.map((s) => ({ ...s, rows: result.rows.filter((r) => r.section === s.id) })).filter((s) => s.rows.length > 0)
  const inGuide = (row: CatalogueViewRow) => !!query && !matchesRow(row, normalizeSearch(query))
  const sentence = `${featureCount(result.rows.length)}${filtered ? ` sur ${view.rows.length}` : ""}${filter.onlyNew ? ", nouveautés seulement" : ""}${result.fromGuides ? ` dont la fiche contient « ${query} »` : ""}`
  const [announced, setAnnounced] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setAnnounced(filtered ? sentence : ""), 700)
    return () => clearTimeout(timer)
  }, [sentence, filtered])
  const set = (patch: Partial<CatalogueFilter>) => {
    if (patch.query !== undefined) setWithGuides(false)
    setFilter((f) => ({ ...f, ...patch }))
  }
  const reset = () => {
    setWithGuides(false)
    setFilter(EMPTY_CATALOGUE_FILTER)
    queryRef.current?.focus()
  }

  return (
    <>
      <div className="border-y border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900 lg:sticky lg:top-0 lg:z-10">
        <div className={`${SITE_CONTAINER_CLASS} py-4`}>
          <div role="search" aria-label="Filtrer les fonctionnalités" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
            <div className="sm:col-span-2 lg:col-span-1">
              <label htmlFor={`${uid}-q`} className="mb-1 block text-sm font-semibold text-gray-900 dark:text-gray-100">Chercher un mot</label>
              <input
                ref={queryRef}
                id={`${uid}-q`}
                type="search"
                autoComplete="off"
                value={filter.query}
                onChange={(e) => set({ query: e.target.value })}
                aria-describedby={`${uid}-q-hint`}
                className={`${field} ${query ? active : idle}`}
              />
              <p id={`${uid}-q-hint`} className="mt-1 text-sm text-gray-700 dark:text-gray-300">Par exemple : rappel, liste d&apos;attente, badge.</p>
            </div>
            {FACETS.map((facet) => (
              <div key={facet.key}>
                <label htmlFor={`${uid}-${facet.key}`} className="mb-1 block text-sm font-semibold text-gray-900 dark:text-gray-100">{facet.label}</label>
                <select id={`${uid}-${facet.key}`} value={filter[facet.key]} onChange={(e) => set({ [facet.key]: e.target.value })} className={`${field} ${filter[facet.key] ? active : idle}`}>
                  <option value="">{facet.all}</option>
                  {values[facet.key].map((value) => {
                    const n = result.counts[facet.key][value] ?? 0
                    return <option key={value} value={value} disabled={n === 0 && filter[facet.key] !== value}>{value} ({n})</option>
                  })}
                </select>
              </div>
            ))}
          </div>
          <div className="mt-3 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2 text-[15px] text-gray-800 dark:text-gray-200">
            {/* Announced once typing has stopped, never at each key (the visible sentence is not a live region). */}
            <p role="status" className="sr-only">{announced}</p>
            <p className="m-0">
              <strong className="font-semibold text-gray-900 dark:text-gray-100">{featureCount(result.rows.length)}</strong>
              {filtered && ` sur ${view.rows.length}`}
              {result.fromGuides && ` dont la fiche contient « ${query} »`}
            </p>
            {FACETS.filter((f) => filter[f.key]).map((facet) => (
              <button key={facet.key} type="button" onClick={() => { set({ [facet.key]: "" }); document.getElementById(`${uid}-${facet.key}`)?.focus() }} className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border border-blue-700 bg-blue-50 px-3 text-sm text-blue-900 dark:border-blue-300 dark:bg-blue-950 dark:text-blue-100 forced-colors:border-[CanvasText] ${focusRing}`}>
                <span className="sr-only">Retirer le filtre </span>
                {filter[facet.key]}
                <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 fill-none stroke-current stroke-2"><path d="M2 2l8 8M10 2l-8 8" strokeLinecap="round" /></svg>
              </button>
            ))}
            {hasNew && (
              // Shown whenever the catalogue has new rows, even at 0 with the other filters: never
              // removed under the focus, and always there to undo. Its tick is its removable label.
              <label htmlFor={`${uid}-new`} className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm">
                <input id={`${uid}-new`} type="checkbox" checked={filter.onlyNew} onChange={(e) => set({ onlyNew: e.target.checked })} className={`h-4 w-4 rounded border-gray-500 accent-blue-700 dark:accent-blue-400 ${focusRing}`} />
                Nouveautés seulement ({result.newCount})
              </label>
            )}
            {result.moreInGuides > 0 && (
              <button type="button" onClick={() => { setWithGuides(true); queryRef.current?.focus() }} className={`min-h-8 text-sm ${link}`}>
                Voir aussi les {result.moreInGuides} dont la fiche contient «&nbsp;{query}&nbsp;»
              </button>
            )}
            {filtered && (
              <button type="button" onClick={reset} className={`min-h-8 text-sm sm:ml-auto ${link}`}>Tout afficher</button>
            )}
          </div>
        </div>
      </div>

      <div className={`${SITE_CONTAINER_CLASS} grid gap-x-10 pb-20 pt-8 lg:grid-cols-[15rem_1fr]`}>
        {sections.length > 0 && (
          <nav aria-labelledby={`${uid}-toc`} className="self-start text-[15px] max-lg:mb-8 lg:sticky lg:top-60">
            <h2 id={`${uid}-toc`} className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">Sections</h2>
            <ul className="m-0 list-none p-0 max-lg:flex max-lg:flex-wrap max-lg:gap-2 lg:border-l lg:border-gray-200 lg:dark:border-gray-800">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-gray-800 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800 max-lg:border max-lg:border-gray-300 max-lg:dark:border-gray-700 lg:min-h-9 lg:rounded-l-none ${focusRing}`}>
                    <span className="underline underline-offset-2">{s.title}</span>
                    <span className="tabular-nums text-gray-700 dark:text-gray-300"><span className="sr-only">, </span>{s.rows.length}<span className="sr-only"> {s.rows.length > 1 ? "fonctionnalités" : "fonctionnalité"}</span></span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="min-w-0 lg:col-start-2">
          {sections.length === 0 && (
            <div className="py-12 text-center text-gray-800 dark:text-gray-200">
              <p>Aucune fonctionnalité ne correspond à ces critères.</p>
              <button type="button" onClick={reset} className={`mt-3 min-h-11 rounded-lg border border-blue-700 px-5 text-base font-medium text-blue-700 hover:bg-blue-50 dark:border-blue-300 dark:text-blue-300 dark:hover:bg-blue-950 ${focusRing}`}>Tout afficher</button>
            </div>
          )}
          {sections.map((s) => {
            const themes = [...new Set(s.rows.map((r) => r.theme))]
            return (
              <section key={s.id} aria-labelledby={s.id} className="mb-14 scroll-mt-6 lg:scroll-mt-60">
                <h2 id={s.id} tabIndex={-1} className="scroll-mt-6 text-2xl font-bold tracking-tight text-gray-900 focus:outline-none dark:text-gray-50 lg:scroll-mt-60">{s.title}</h2>
                <p className="mt-1 max-w-[65ch] text-gray-700 dark:text-gray-300">{s.intro}</p>
                {themes.map((theme) => (
                  <div key={theme ?? ""}>
                    {theme && <h3 id={`${s.id}-${slug(theme)}`} className="mb-2 mt-7 text-base font-semibold text-gray-900 dark:text-gray-100">{theme}</h3>}
                    <Rows rows={s.rows.filter((r) => r.theme === theme)} query={query} fromGuides={inGuide} labelledBy={theme ? `${s.id}-${slug(theme)}` : s.id} />
                  </div>
                ))}
              </section>
            )
          })}
        </div>
      </div>
    </>
  )
}

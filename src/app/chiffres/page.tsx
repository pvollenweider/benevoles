// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { notFound } from "next/navigation"
import JsonLd from "@/components/public/JsonLd"
import { pageAvailable, publicPage, publicPageMetadata } from "@/lib/doc-pages"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import { figuresDate, formatFigure, type FigureKey } from "@/lib/public-figures"
import { loadPublicFigures } from "@/lib/public-figures-load"
import { SITE_NAME } from "@/lib/seo-metadata"
import { publicPageJsonLd } from "@/lib/structured-data"
import { apexBaseUrl } from "@/lib/urls"

const PATH = "/chiffres"

// One picture per figure, drawn in a 32-unit box in the action blue and its tint (decorative: the
// words say it); in forced colours the system's colours.
const LINE = "fill-none stroke-blue-600 forced-colors:stroke-[CanvasText] dark:stroke-blue-400"
const TINT = "fill-blue-100 stroke-blue-600 forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText] dark:fill-blue-900 dark:stroke-blue-400"
const FIGURE_ICONS: Record<FigureKey, React.ReactNode> = {
  // An organisation: a house with its door.
  organizations: (
    <>
      <path className={TINT} d="M4 28V12L16 4L28 12V28Z" />
      <path className={LINE} d="M13 28V19H19V28" />
    </>
  ),
  // An event: a calendar.
  events: (
    <>
      <rect className={TINT} x="4" y="6" width="24" height="21" rx="4" />
      <path className={LINE} d="M4 12.5H28M10 3.5V8.5M22 3.5V8.5M10 19H12M15 19H17M20 19H22" />
    </>
  ),
  // A shift: a clock.
  shifts: (
    <>
      <circle className={TINT} cx="16" cy="16" r="12" />
      <path className={LINE} d="M16 9V16L21 19" />
    </>
  ),
  // A registration: a calendar with a tick.
  registrations: (
    <>
      <rect className={TINT} x="4" y="6" width="24" height="21" rx="4" />
      <path className={LINE} d="M4 12.5H28M10 3.5V8.5M22 3.5V8.5M11 20L14.5 23.5L21 16.5" />
    </>
  ),
  // The people: two heads and their shoulders.
  people: (
    <>
      <circle className={TINT} cx="11" cy="11" r="4.5" />
      <circle className={LINE} cx="23" cy="12" r="3.5" />
      <path className={LINE} d="M2 27C2 21 5.5 18 11 18C16.5 18 20 21 20 27M22 18.5C26 18.5 29.5 21 29.5 26" />
    </>
  ),
}

// Rendered per request: the figures are read from the database (and dated the day they are read),
// and the page exists only on the hosted service (an instance that is not it would show its own
// totals under this name).
export const dynamic = "force-dynamic"

export function generateMetadata(): Metadata {
  return publicPageMetadata(PATH, apexBaseUrl())
}

/**
 * /chiffres (D2 of the visual proposals): how much the platform has seen, in totals read from the
 * platform counters (src/lib/public-figures-load.ts), exact and dated at the foot: one big figure
 * and its words per line, no tiles. Totals only, never one organisation or one person.
 */
export default async function FiguresPage() {
  const page = publicPage(PATH)
  if (!pageAvailable(page)) notFound()
  const figures = await loadPublicFigures()
  const date = figuresDate(new Date())
  return (
    <>
      <JsonLd data={publicPageJsonLd(PATH, apexBaseUrl(), [], loadDocLastmod())} />
      <h1>{SITE_NAME} en chiffres</h1>
      <p className="text-lg">Ce que la plateforme a vu passer.</p>

      {/* One figure per line, read as a sentence (« 310 organisations créées, 293 sont actives
          aujourd'hui »): its picture, the number, then what it counts and its context. */}
      <ul role="list" className="not-prose mt-10 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 sm:grid-cols-[auto_minmax(0,auto)_minmax(0,1fr)] sm:gap-x-6">
        {figures.map((f) => (
          <li key={f.key} className="col-span-2 grid grid-cols-subgrid sm:col-span-3 items-center border-b border-gray-200 py-4 dark:border-gray-800">
            <span aria-hidden="true" className="hidden h-14 w-14 sm:flex items-center justify-center rounded-2xl bg-blue-50 forced-colors:border forced-colors:border-[CanvasText] dark:bg-blue-950">
              <svg viewBox="0 0 32 32" focusable="false" className="h-9 w-9" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                {FIGURE_ICONS[f.key]}
              </svg>
            </span>
            <span className="text-right text-3xl font-extrabold tabular-nums text-gray-900 dark:text-gray-50 sm:text-4xl">{formatFigure(f.value)}</span>
            <span className="min-w-0 text-lg text-gray-900 [overflow-wrap:anywhere] dark:text-gray-100">
              {f.label}
              <span className="mt-1 block text-base font-normal text-gray-600 dark:text-gray-400">{f.note}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="not-prose mt-4 text-sm text-gray-600 dark:text-gray-400">Chiffres au {date}.</p>

      <h2>Comment lire ces chiffres</h2>
      <p>Ils comptent tout ce qui a été créé sur la plateforme.</p>
      <p>
        Une inscription est une inscription à un créneau. Une personne inscrite sur trois créneaux en compte trois : c&apos;est
        pourquoi les personnes inscrites sont comptées à part.
      </p>
    </>
  )
}

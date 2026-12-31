// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The figures of the public page /chiffres: four cumulative counters of the platform (the ones of
 * the super admin's « Depuis le début », src/lib/usage-counters.ts), the number of people ever
 * registered, and two current counts that put two of them in perspective. Exact totals, dated the
 * day they are read (figuresDate). Totals only: no organisation, no person, nothing a visitor could
 * trace back to one. Pure and Prisma-free; the queries are in src/lib/public-figures-load.ts.
 *
 * The counters count everything created, tests included, and never go down: a deletion does not
 * lower them. A registration is one registration to one shift, not one person.
 */

/** The platform counters shown, in reading order, with the words the page uses for each. */
import { dateText } from "@/lib/dates"

export const PUBLIC_FIGURE_METRICS = ["organizations", "events", "shifts", "registrations"] as const
export type PublicFigureMetric = (typeof PUBLIC_FIGURE_METRICS)[number]

/** A figure of the page: a platform counter, or the people registered (counted from the volunteers). */
export type FigureKey = PublicFigureMetric | "people"

/** What the database holds right now, for the figures that are not a counter and the two notes that need it. */
export type CurrentCounts = { organizationsActive: number; eventsPublished: number; peopleRegistered: number }

export type PublicFigure = { key: FigureKey; value: number; label: string; note: string }

/** « 39 179 »: thousands separated by a narrow no-break space, as in French. */
export function formatFigure(n: number): string {
  return n.toLocaleString("fr-FR")
}

/**
 * The day of the reading, « 2 décembre 2026 », in the time zone of the service: the figures are
 * read when the page is, so this is their date.
 */
export function figuresDate(now: Date): string {
  return dateText(now, "fr", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zurich" })
}

/**
 * The figures from the platform counters and the current counts, in reading order. A counter that
 * is missing counts as 0; unknown metrics are ignored.
 */
export function publicFigures(counters: readonly { metric: string; value: bigint | number }[], now: CurrentCounts): PublicFigure[] {
  const byMetric = new Map(counters.map((c) => [c.metric, Number(c.value)]))
  const counter = (key: PublicFigureMetric) => byMetric.get(key) ?? 0
  return [
    { key: "organizations", value: counter("organizations"), label: "organisations créées", note: `${formatFigure(now.organizationsActive)} ${now.organizationsActive === 1 ? "est active" : "sont actives"} aujourd'hui` },
    { key: "events", value: counter("events"), label: "événements créés", note: `${formatFigure(now.eventsPublished)} ${now.eventsPublished === 1 ? "est publié" : "sont publiés"} aujourd'hui` },
    { key: "shifts", value: counter("shifts"), label: "créneaux créés", note: "séries de créneaux comprises" },
    { key: "registrations", value: counter("registrations"), label: "inscriptions à des créneaux", note: "une par créneau choisi" },
    { key: "people", value: now.peopleRegistered, label: "personnes inscrites", note: "à des créneaux" },
  ]
}

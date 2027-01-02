// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale, isFrench } from "@/i18n/current"
import { dateText, dayOfMonthText } from "@/lib/dates"
import { registrantWordOf } from "./registrant-word"
import { eventLead, orgHomeDescription, signUpInvite, wantedOn } from "./share-sentences"
import type { Metadata } from "next"
import type { PageAddresses } from "@/lib/language-addresses"
import { robotsFor, type Visibility } from "./event-visibility"
import { ogImageAlt } from "./landing-seo"
import { OG_LOCALE, SOCIAL_IMAGE } from "./seo-metadata"

/** The language of the texts shared with the link. */
const shareLocale = () => (isFrench() ? OG_LOCALE : "en_GB")

/**
 * The preview of a shared event link (#564): what WhatsApp, a newsletter or a social network shows
 * when an organizer pastes the event's public URL. Only a published event gets it; a draft or an
 * archived one keeps the minimal metadata (no title, noindex), so a guessed slug gives nothing
 * away. Everything here is already on the public page: title, description, dates. No remaining
 * places (stale in caches) and never a personal token: the URL is the event's public one.
 */

export const PREVIEW_DESCRIPTION_MAX = 200

export type EventForMetadata = Visibility & {
  title: string
  description: string | null
  /** Calendar days, stored at midnight UTC: the dates as the organization entered them. */
  startDate: Date
  endDate: Date
  organizationName: string
  /** The organisation's word for the people who sign up (#1919). */
  registrantWord?: string
  /** The kind of the event (#2049). */
  kind?: string
}

/** How much of a text is read to write its preview. */
export const PREVIEW_SOURCE_MAX = 2000

/**
 * The event's own description as one plain line: Markdown markers, HTML tags and line breaks removed,
 * whitespace collapsed, cut on a word boundary with « … » past `max` characters. Empty when
 * nothing readable is left.
 */
export function previewText(text: string | null | undefined, max = PREVIEW_DESCRIPTION_MAX): string {
  if (!text) return ""
  // Only the start of the text can end up in a preview. The patterns below get slow on a long
  // text built for it (thousands of `[`, `<` or empty lines), and an info page holds up to 20,000
  // characters, read on each public rendering (#1531).
  const plain = text.slice(0, Math.max(PREVIEW_SOURCE_MAX, max * 10))
    .replace(/<[^>]*>/g, " ") // raw HTML tags (Markdown allows them)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1") // images: keep the alt text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links: keep the label
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/gm, "") // headings, quotes, list items
    .replace(/(\*\*|__|\*|~~|`+)(?=\S)([^\n]*?\S)\1/g, "$2") // emphasis and inline code
    .replace(/^\s*([-*_]\s*){3,}$/gm, "") // horizontal rules
    .replace(/\s+/g, " ")
    .trim()
  if (plain.length <= max) return plain
  const cut = plain.slice(0, max - 1)
  const space = cut.lastIndexOf(" ")
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.!?-]+$/, "")}…`
}

const day = (d: Date, opts: Intl.DateTimeFormatOptions) =>
  dateText(d, currentLocale(), { timeZone: "UTC", ...opts })

/**
 * « le 6 juin 2031 », « du 5 au 7 juin 2031 », « du 30 mai au 2 juin 2031 », « du 30 décembre 2031
 * au 2 janvier 2032 ». The dates are calendar days (midnight UTC, the day as entered in the
 * organization's time zone), so they are formatted in UTC: formatting them in a zone west of UTC
 * would give the day before.
 */
export function eventDateRange(start: Date, end: Date): string {
  const full: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }
  const s = start.toISOString().slice(0, 10)
  const e = end.toISOString().slice(0, 10)
  if (!isFrench()) {
    if (e <= s) return `on ${day(start, full)}`
    const from = s.slice(0, 7) === e.slice(0, 7) ? dayOfMonthText(start, currentLocale(), "UTC") : day(start, s.slice(0, 4) === e.slice(0, 4) ? { day: "numeric", month: "long" } : full)
    return `from ${from} to ${day(end, full)}`
  }
  if (e <= s) return `le ${day(start, full)}`
  if (s.slice(0, 7) === e.slice(0, 7)) return `du ${dayOfMonthText(start, currentLocale(), "UTC")} au ${day(end, full)}`
  if (s.slice(0, 4) === e.slice(0, 4)) return `du ${day(start, { day: "numeric", month: "long" })} au ${day(end, full)}`
  return `du ${day(start, full)} au ${day(end, full)}`
}

/** Search engines show about this many characters of a page's meta description. */
export const META_DESCRIPTION_MAX = 160

/** Ends the sentence with a full stop unless it already ends with one (or with « … »). */
const sentence = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`)

/**
 * The meta description of a published event page, also its link preview (#564, #773): one plain
 * line of at most 160 characters, from the event's public data only (description, title, dates,
 * organisation). The longest of these that fits:
 *   - with a description: « {description}. Bénévoles recherchés du … au …. », else the description alone;
 *   - without: « {organisation} cherche des bénévoles pour {événement}, du … au …. Choisissez vos
 *     créneaux et inscrivez-vous en ligne, sans créer de compte. », else its first sentence, cut
 *     on a word boundary if the title is very long.
 * An activity (#2049) says « Rendez-vous du … au …. » and « {événement}, du … au …, avec {organisation}. »
 * No remaining places (stale in caches) and nothing personal.
 */
export function eventShareDescription(e: Pick<EventForMetadata, "title" | "description" | "startDate" | "endDate" | "organizationName" | "registrantWord" | "kind">): string {
  const word = registrantWordOf(e.registrantWord)
  const max = META_DESCRIPTION_MAX
  const dates = eventDateRange(e.startDate, e.endDate)
  const own = previewText(e.description, max)
  const lead = eventLead({ ...e, dates, word })
  const candidates = own ? [`${sentence(own)} ${wantedOn(word, dates, e.kind)}`, own] : [`${lead} ${signUpInvite()}`, lead]
  return candidates.find((c) => c.length <= max) ?? previewText(candidates[candidates.length - 1], max)
}

/** The canonical address, and those of the other languages, except on a page kept out of search engines. */
const alternatesOf = ({ canonicalUrl, languages }: PageAddresses, robots: Metadata["robots"]): Metadata["alternates"] =>
  ({ canonical: canonicalUrl, ...(languages && !robots && { languages }) })

/**
 * Metadata of a public event page. Published: title, description, canonical URL on the
 * organization's host, Open Graph and Twitter card with the platform's image; listed ones are
 * indexable, unlisted ones stay noindex with the same preview (their link is meant to be shared).
 * Draft and archived: noindex and nothing else. Unknown (deleted, wrong organization): nothing.
 */
export function eventPageMetadata(
  e: EventForMetadata | null,
  links: PageAddresses & { imageUrl: string },
): Metadata {
  const robots = robotsFor(e)
  if (!e || e.publicStatus !== "published") return robots ? { robots } : {}
  const description = eventShareDescription(e)
  const image = { url: links.imageUrl, ...SOCIAL_IMAGE, alt: ogImageAlt() }
  return {
    title: e.title,
    description,
    alternates: alternatesOf(links, robots),
    openGraph: {
      type: "website",
      siteName: e.organizationName,
      locale: shareLocale(),
      url: links.canonicalUrl,
      title: e.title,
      description,
      images: [image],
    },
    twitter: { card: "summary_large_image", title: e.title, description, images: [image] },
    ...(robots ? { robots } : {}),
  }
}

/**
 * Metadata of an event's information page (/<event>/<page>): « {page} · {événement} » as title,
 * the page's own text as description, else the event's (#773). Same visibility rules as the
 * event page: only a published event gives anything away, an unlisted one stays noindex, a draft
 * or an archived one gets noindex alone, an unknown event or page nothing.
 */
export function eventInfoPageMetadata(e: EventForMetadata | null, page: { title: string; content: string } | null, addresses: PageAddresses): Metadata {
  const robots = robotsFor(e)
  if (!e || e.publicStatus !== "published" || !page) return robots ? { robots } : {}
  return {
    title: `${page.title} · ${e.title}`,
    description: previewText(page.content, META_DESCRIPTION_MAX) || eventShareDescription(e),
    alternates: alternatesOf(addresses, robots),
    ...(robots ? { robots } : {}),
  }
}

/**
 * Metadata of an organisation's public page (<slug>.benevol.app): its own title, a description,
 * the canonical URL on its host and the same link preview as its events (the platform's card).
 */
export function orgHomeMetadata(org: { name: string; title: string; registrantWord?: string; eventKindDefault?: string }, links: PageAddresses & { imageUrl: string }, robots?: Metadata["robots"]): Metadata {
  const description = orgHomeDescription(org.name, registrantWordOf(org.registrantWord), org.eventKindDefault)
  const image = { url: links.imageUrl, ...SOCIAL_IMAGE, alt: ogImageAlt() }
  return {
    title: org.title,
    description,
    alternates: alternatesOf(links, robots),
    openGraph: { type: "website", siteName: org.name, locale: shareLocale(), url: links.canonicalUrl, title: org.title, description, images: [image] },
    twitter: { card: "summary_large_image", title: org.title, description, images: [image] },
    ...(robots ? { robots } : {}),
  }
}

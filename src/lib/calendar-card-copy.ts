// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Mon calendrier » on the personal pages (#961): when it shows. Pure, shared by both pages; the
 * words are in messages/fr/personal/calendar.json, read by the card (src/components/public/CalendarSubscribeCard.tsx).
 */

export type CalendarFeedUrls = { https: string; webcal: string }

/**
 * What the card shows, or null for no card: only with at least one confirmed shift (a waitlist
 * entry or a request never goes into a calendar) and a subscription address from the server. The
 * one-off file of the whole planning only with several confirmed shifts: with one, the link under
 * that shift does the same. `alwaysDownload` keeps it from the first confirmed shift on a page
 * that has no per-shift link (the organisation page).
 */
export function calendarCard(
  registrations: { status: string }[],
  feed: CalendarFeedUrls | null | undefined,
  downloadHref: string,
  { alwaysDownload = false }: { alwaysDownload?: boolean } = {},
): { webcalUrl: string; httpsUrl: string; downloadHref: string | null } | null {
  const confirmed = registrations.filter((r) => r.status === "active").length
  if (confirmed === 0 || !feed) return null
  return { webcalUrl: feed.webcal, httpsUrl: feed.https, downloadHref: alwaysDownload || confirmed > 1 ? downloadHref : null }
}

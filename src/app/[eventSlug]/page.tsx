import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"
import { NextIntlClientProvider } from "next-intl"
import { getLocale } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"
import { eventKindOf } from "@/lib/event-kind"
import { prisma } from "@/lib/prisma"
import { resolveOrgSlug } from "@/lib/resolve-org"
import { eventPageMetadata } from "@/lib/event-share"
import { publicEventInclude, publicEventPayload } from "@/lib/public-event"
import { apexBaseUrl, eventPublicUrl, orgPageFooterSite } from "@/lib/urls"
import { apexHref } from "@/lib/apex-links"
import EventPageClient, { type EventData } from "./EventPageClient"
import { consentPrivacyHref } from "@/lib/public-signup"
import { GROUP_PARAM, parseGroupCode, resolveGroupFilter } from "@/lib/group-links"
import { SHIFT_SHARE_PARAM, parseShiftShareCode, shiftShareBooking, shiftShareView, type ShiftShareView } from "@/lib/shift-share-links"
import { orgTimeZone } from "@/lib/time-zone"
import { LANGUAGE_PARAM, isLocale } from "@/i18n/locales"
import { pageAddresses } from "@/lib/language-addresses"
import { EMBED_PARAM, isEmbedMode } from "@/lib/embed"
import { publicShifts } from "@/lib/role-assignment"

// Only a published event gives its title and its link preview (#564); unlisted (#414), draft and
// archived events are noindex. The canonical URL is the event's public one on the organization's
// host, whatever host or historical slug the request came through.
//
// The page and its metadata share this one query, and the page awaits it: the metadata is then
// resolved by the time the page's shell is sent, so its tags (description included) land in the
// <head>. Otherwise Next.js may stream them into the <body> when the metadata query finishes last,
// where Lighthouse and HTML-only crawlers don't look for them (#773).
// It reads what the public API reads (src/lib/public-event.ts): the page is server-rendered with
// its data instead of fetching it after hydration, which kept the schedule (and the largest
// paint) waiting for the JavaScript, then for a second request (#773).
const loadEvent = cache((organizationId: string, slug: string) =>
  prisma.event.findFirst({ where: { slug, organizationId }, include: publicEventInclude }),
)

export async function generateMetadata({ params, searchParams }: {
  params: Promise<{ eventSlug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<Metadata> {
  const { eventSlug } = await params
  const embed = isEmbedMode((await searchParams)[EMBED_PARAM])
  const rawOrgSlug = (await headers()).get("x-org-slug")
  if (!rawOrgSlug) return {}
  const resolved = await resolveOrgSlug(rawOrgSlug, `/${eventSlug}`)
  if (!resolved || resolved.redirectUrl) return {}
  const event = await loadEvent(resolved.org.id, eventSlug)
  if (!event) return {} // deleted, or another organization's slug
  const metadata = eventPageMetadata(
    { ...event, organizationName: resolved.org.name, registrantWord: resolved.org.registrantWord },
    // The platform's social card lives on the apex host (src/app/og-image.png/route.tsx).
    { ...await pageAddresses(eventPublicUrl(resolved.org.slug, event.slug)), imageUrl: `${apexBaseUrl()}/og-image.png` },
  )
  // The embeddable variant (#948) is the same page in another site's frame: never indexed itself,
  // its canonical stays the public page.
  return embed ? { ...metadata, robots: { index: false, follow: false } } : metadata
}

export default async function EventPage({ params, searchParams }: {
  params: Promise<{ eventSlug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { eventSlug } = await params
  const rawOrgSlug = (await headers()).get("x-org-slug")
  if (!rawOrgSlug) notFound()

  // Share link per group (#947): `?groupe=<code>`, kept through a historical organisation address,
  // like the embeddable variant (#948), `?embed=1`.
  const query = await searchParams
  const rawGroup = query[GROUP_PARAM]
  const groupCode = parseGroupCode(rawGroup)
  const embed = isEmbedMode(query[EMBED_PARAM])
  const kept = new URLSearchParams()
  if (groupCode) kept.set(GROUP_PARAM, groupCode)
  if (embed) kept.set(EMBED_PARAM, "1")
  const language = query[LANGUAGE_PARAM]
  if (isLocale(language)) kept.set(LANGUAGE_PARAM, language)
  const resolved = await resolveOrgSlug(rawOrgSlug, `/${eventSlug}${kept.size ? `?${kept}` : ""}`)
  if (!resolved) notFound()
  if (resolved.redirectUrl) redirect(resolved.redirectUrl)

  // Same condition as the page's data (src/app/api/public/[eventSlug]/route.ts): an unknown or
  // unpublished event answers a real 404 with the 404 page, not « Événement introuvable. ».
  const event = await loadEvent(resolved.org.id, eventSlug)
  if (!event || event.publicStatus !== "published") notFound()

  // The link of this event with that code, if any: an unknown code shows the whole event, no error.
  const groupLink = groupCode
    ? await prisma.eventGroupLink.findFirst({ where: { eventId: event.id, code: groupCode }, select: { code: true, name: true, roleNames: true, hideFull: true } })
    : null
  // The roles the page shows: a role assigned by the organisation only (#1145) is not one of them.
  const groupFilter = resolveGroupFilter(rawGroup === undefined ? null : (groupCode ?? ""), groupLink, [...new Set(publicShifts(event.shifts).map((s) => s.roleName))])

  // Share link for one shift (#1386): `?partage=<code>`. A code that doesn't parse, a link of
  // another event or an unknown one changes nothing (the page shows the whole event, no notice).
  // The same value keeps its other meaning, a shift proposed by an email (#869): a shift id is not
  // shaped like a share code, so `parseShiftShareCode` leaves it alone.
  const rawShiftShare = query[SHIFT_SHARE_PARAM]
  const shiftShareCode = parseShiftShareCode(rawShiftShare)
  const shiftShareLink = shiftShareCode
    ? await prisma.shiftShareLink.findFirst({
        where: { eventId: event.id, code: shiftShareCode },
        select: { code: true, shiftId: true, acceptsAfterClose: true },
      })
    : null
  const shareableIds = new Set(publicShifts(event.shifts).map((s) => s.id))
  const linkShift = shiftShareLink ? event.shifts.find((s) => s.id === shiftShareLink.shiftId && shareableIds.has(s.id)) : null
  const shiftShare: ShiftShareView = shiftShareLink && linkShift
    ? shiftShareView(
        shiftShareBooking({
          event,
          shift: linkShift,
          occupied: linkShift.registrations.length,
          acceptsAfterClose: shiftShareLink.acceptsAfterClose,
          now: new Date(),
          timeZone: orgTimeZone(event.organization),
        }),
        shiftShareLink.code,
        shiftShareLink.shiftId,
      )
    : { kind: "none" }

  const footerSite = orgPageFooterSite()
  const { common, eventPage, eventSchedule, footer, linkRequest, replies, rhythm, shiftInfo, signupErrors, signupFields, signupForm, withdrawal, workload } = await eventMessages(eventKindOf(event.kind))
  return (
    <NextIntlClientProvider locale={await getLocale()} messages={{ common, eventPage, eventSchedule, footer, linkRequest, replies, rhythm, shiftInfo, signupErrors, signupFields, signupForm, withdrawal, workload }}>
      <EventPageClient
        // On the organisation's host, the privacy page is linked on the site's address (no 308).
        privacyHref={apexHref(consentPrivacyHref(), footerSite.apexBase)}
        footerSite={footerSite}
        orgSlug={resolved.org.slug}
        eventSlug={eventSlug}
        initialEvent={publicEventPayload(event) as EventData}
        groupFilter={groupFilter}
        shiftShare={shiftShare}
        embed={embed}
        kind={eventKindOf(event.kind)}
      />
    </NextIntlClientProvider>
  )
}

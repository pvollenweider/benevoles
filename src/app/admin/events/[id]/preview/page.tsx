// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getTranslations } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"
import { eventKindOf } from "@/lib/event-kind"
import { getOrgContext } from "@/lib/auth-guard"
import EventPageClient from "@/app/[eventSlug]/EventPageClient"
import { consentPrivacyHref } from "@/lib/public-signup"
import HelpLink from "@/components/admin/HelpLink"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("eventPreview"))("title"), robots: { index: false, follow: false } }
}

// The public event page as volunteers will see it, drafts included (#370): same component, fed by
// the admin preview API, registering nothing.
export default async function EventPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params

  const event = await ctx.db.event.findFirst({
    where: { id },
    select: { id: true, slug: true, kind: true, organization: { select: { slug: true } } },
  })
  if (!event) notFound()

  const t = await getTranslations("eventPreview")
  const { common, eventPage, eventPreview, eventSchedule, linkRequest, replies, rhythm, shiftInfo, signupErrors, signupFields, signupForm, withdrawal, workload } = await eventMessages(eventKindOf(event.kind))
  return (
    <NextIntlClientProvider locale={await getLocale()} messages={{ common, eventPage, eventPreview, eventSchedule, linkRequest, replies, rhythm, shiftInfo, signupErrors, signupFields, signupForm, withdrawal, workload }}>
      <EventPageClient
        kind={eventKindOf(event.kind)}
        privacyHref={consentPrivacyHref()}
        orgSlug={event.organization.slug}
        eventSlug={event.slug}
        preview={{ eventId: event.id, adminEventUrl: `/admin/events/${event.id}`, helpLink: <HelpLink route="/admin/events/[id]/preview" />, texts: { unavailable: t("unavailable"), offline: t("offline"), submit: t("submit") } }}
      />
    </NextIntlClientProvider>
  )
}

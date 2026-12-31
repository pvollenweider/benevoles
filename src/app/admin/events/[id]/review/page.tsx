// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { canPublish } from "@/lib/event-wizard"
import { loadReviewChecks } from "@/lib/review-checks-data"
import { acceptsRegistrations } from "@/lib/registration-window"
import { eventPublicUrl } from "@/lib/urls"
import WizardSteps from "@/components/admin/WizardSteps"
import PublishToggle from "@/components/admin/PublishToggle"
import { canPublish as orgCanPublish } from "@/lib/org-approval"
import EventShareLink from "@/components/admin/EventShareLink"
import HelpLink from "@/components/admin/HelpLink"
import ReviewChecklist from "@/components/admin/ReviewChecklist"
import { ROSTER_DOC_LINKS, ROSTER_DOC_TOPIC, ROSTER_PUBLISH_NOTE, ROSTER_PUBLISH_NOTE_ON, ROSTER_SETTING_LINK } from "@/lib/shift-roster-text"
import DocTopicLink from "@/components/admin/DocTopicLink"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("eventReview"))("title") })

const linkClass =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/** Step 3 of the event creation (#401): what's set, what's missing, then publish or stay a draft. */
export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations("eventReview")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params

  const now = new Date()
  const loaded = await loadReviewChecks(t, ctx.db, id, now)
  if (!loaded) notFound()
  const { event, checks } = loaded
  const ready = canPublish(checks)
  const published = event.publicStatus === "published"
  const publicUrl = eventPublicUrl(event.organization.slug, event.slug)

  return (
    <ViewTexts views={["shareLink"]}>
    <div className="space-y-6 max-w-2xl">
      <WizardSteps current={3} eventId={event.id} />
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <HelpLink route="/admin/events/[id]/review" />
        <p role="status" className="text-sm text-gray-700 mt-1">
          {published
            ? acceptsRegistrations(event, now)
              ? t("published")
              : t("publishedClosed")
            : t("draft")}
        </p>
      </div>

      <section aria-labelledby="review-checks" className="space-y-2">
        <h2 id="review-checks" className="text-base font-semibold text-gray-900">{t("checks.title")}</h2>
        <ReviewChecklist checks={checks} />
      </section>

      <section aria-labelledby="review-preview" className="space-y-2">
        <h2 id="review-preview" className="text-base font-semibold text-gray-900">{t("preview.title")}</h2>
        <p className="text-sm text-gray-700">
          {t.rich("preview.text", { link: (chunks) => <Link href={`/admin/events/${event.id}/preview`} className={linkClass}>{chunks}</Link> })}
        </p>
      </section>

      <section aria-labelledby="review-publish" className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
        <h2 id="review-publish" className="text-base font-semibold text-gray-900">{t("publish.title")}</h2>
        {published ? (
          <>
            <EventShareLink url={publicUrl} />
            <div className="flex flex-wrap gap-3 items-center">
              <Link href={`/admin/events/${event.id}/share`} className={linkClass}>{t("publish.links")}</Link>
              <Link href={`/admin/events/${event.id}/qr`} className={linkClass}>{t("publish.qr")}</Link>
              <Link href={`/admin/events/${event.id}/invitations`} className={linkClass}>{t("publish.invite")}</Link>
              <Link href={`/admin/events/${event.id}`} className={linkClass}>{t("publish.preview")}</Link>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-700">
              {ready
                ? t("publish.what")
                : t("publish.incomplete")}
            </p>
            {/* Shift roster (#1068): an informative note, never a condition of publication; on by
                default for a new event, so it recalls the duty to inform and where to turn it off. */}
            <p className="text-sm text-gray-700">
              {event.shiftRosterEnabled ? ROSTER_PUBLISH_NOTE_ON : ROSTER_PUBLISH_NOTE}{" "}
              {event.shiftRosterEnabled && <><DocTopicLink href={ROSTER_DOC_LINKS.publish} about={ROSTER_DOC_TOPIC} />{" "}<span aria-hidden="true">·</span>{" "}</>}
              <Link href={`/admin/events/${event.id}/edit#event-shift-roster-setting`} className={linkClass}>{ROSTER_SETTING_LINK}</Link>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {ready ? <PublishToggle eventId={event.id} currentStatus={event.publicStatus} awaitingValidation={!orgCanPublish(event.organization)} /> : null}
              <Link href={`/admin/events/${event.id}`} className={linkClass}>{t("publish.later")}</Link>
            </div>
          </>
        )}
      </section>
    </div>
    </ViewTexts>
  )
}
